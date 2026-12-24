import { expect, test, vi } from 'vitest'
import { recordAudit } from '../../src/platform/audit/record.server'
import {
  fingerprintIntent,
  idempotencyKey,
  runIdempotent,
} from '../../src/platform/execution/idempotency.server'
import {
  computeBackoffMs,
  deliverOutboxBatch,
  enqueueOutboxEvent,
} from '../../src/platform/execution/outbox.server'
import {
  checkRateLimit,
  evaluateSlidingWindow,
  rateLimitKey,
} from '../../src/platform/execution/rate-limit.server'
import {
  assertValidBlobKey,
  buildBlobKey,
  requestDownloadGrant,
  requestUploadGrant,
  validateBlobDescriptor,
} from '../../src/platform/storage/policy.server'
import { auditSink } from '../../src/infrastructure/firebase/audit.server'
import { idempotencyStore } from '../../src/infrastructure/firebase/idempotency.server'
import { outboxStore, outboxWriter } from '../../src/infrastructure/firebase/outbox.server'
import { rateLimitStore } from '../../src/infrastructure/firebase/rate-limit.server'
import { blobStore } from '../../src/infrastructure/firebase/storage.server'
import {
  platformOutbox,
  platformStorage,
  withPlatform,
} from '../../src/interfaces/app/server/root.server'
import type { AuditEntry, AuditSink } from '../../src/platform/audit/sink.contract'
import type {
  IdempotencyReceipt,
  IdempotencyStore,
} from '../../src/platform/execution/idempotency.contract'
import type { OutboxEvent, OutboxStore } from '../../src/platform/execution/outbox.contract'
import type {
  RateLimitBucket,
  RateLimitStore,
} from '../../src/platform/execution/rate-limit.contract'
import type { RequestContext } from '../../src/platform/request/context.contract'
import type { BlobStore } from '../../src/platform/storage/blob.contract'

const authedRequest: RequestContext = Object.freeze({
  requestId: 'req-1',
  principal: Object.freeze({ userId: 'u-1' }),
})
const anonRequest: RequestContext = Object.freeze({
  requestId: 'req-anon',
  principal: null,
})
const sampleUuid = '11111111-1111-4111-8111-111111111111'
const sampleSha256 = 'a'.repeat(64)

function memoryIdempotency(): IdempotencyStore {
  const map = new Map<string, IdempotencyReceipt>()
  return {
    read: (key) => Promise.resolve(map.get(key) ?? null),
    save: (key, receipt) => {
      map.set(key, receipt)
    },
  }
}

function memoryOutbox(): { store: OutboxStore; rows: Map<string, OutboxEvent> } {
  const rows = new Map<string, OutboxEvent>()
  const store: OutboxStore = {
    enqueue: (event) => {
      if (rows.has(event.id)) throw new Error('Already exists')
      rows.set(event.id, event)
    },
    claimDue: (nowMs, limit) =>
      Promise.resolve(
        [...rows.values()]
          .filter((e) => e.status === 'pending' && e.availableAtMs <= nowMs)
          .sort((a, b) => a.availableAtMs - b.availableAtMs)
          .slice(0, limit),
      ),
    markDelivered: (id, deliveredAtMs) => {
      const row = rows.get(id)
      if (row) rows.set(id, { ...row, status: 'delivered', deliveredAtMs, lastError: null })
      return Promise.resolve()
    },
    markRetry: (id, attempts, nextAvailableAtMs, errorCode) => {
      const row = rows.get(id)
      if (row)
        rows.set(id, {
          ...row,
          attempts,
          availableAtMs: nextAvailableAtMs,
          lastError: errorCode,
        })
      return Promise.resolve()
    },
    markDeadLetter: (id, attempts, errorCode) => {
      const row = rows.get(id)
      if (row) rows.set(id, { ...row, status: 'dead_letter', attempts, lastError: errorCode })
      return Promise.resolve()
    },
  }
  return { store, rows }
}

function memoryRateLimit(): RateLimitStore {
  const map = new Map<string, RateLimitBucket>()
  return {
    read: (key) => Promise.resolve(map.get(key) ?? null),
    save: (key, bucket) => {
      map.set(key, bucket)
    },
  }
}

test('idempotency executes once, replays identical intent, rejects conflict, and re-runs after expiry', async () => {
  const store = memoryIdempotency()
  const hashA = await fingerprintIntent({ b: 2, a: 1, nested: { y: true, x: 'ok' } })
  const hashASame = await fingerprintIntent({ a: 1, nested: { x: 'ok', y: true }, b: 2 })
  const hashB = await fingerprintIntent({ a: 1, b: 3 })
  expect(hashA).toBe(hashASame)
  expect(hashA).not.toBe(hashB)
  expect(await idempotencyKey('org:acme', 'u-1', 'k-1')).toMatch(/^[a-f0-9]{64}$/)

  const effect = vi.fn(() => 'res-1')
  const first = await runIdempotent(
    store,
    {
      scope: 'org:acme',
      actorId: 'u-1',
      requestKey: 'k-1',
      intentHash: hashA,
      nowMs: 1000,
      ttlMs: 500,
    },
    effect,
  )
  expect(first).toEqual({ status: 'executed', resultId: 'res-1' })
  expect(effect).toHaveBeenCalledTimes(1)

  const replay = await runIdempotent(
    store,
    {
      scope: 'org:acme',
      actorId: 'u-1',
      requestKey: 'k-1',
      intentHash: hashA,
      nowMs: 1499,
      ttlMs: 500,
    },
    effect,
  )
  expect(replay).toEqual({ status: 'replayed', resultId: 'res-1' })
  expect(effect).toHaveBeenCalledTimes(1)

  await expect(
    runIdempotent(
      store,
      {
        scope: 'org:acme',
        actorId: 'u-1',
        requestKey: 'k-1',
        intentHash: hashB,
        nowMs: 1499,
        ttlMs: 500,
      },
      effect,
    ),
  ).rejects.toThrow('Idempotency conflict')

  // Half-open expiry [createdAtMs, expiresAtMs): at 1500 it is expired and executes fresh.
  const effectAfter = vi.fn(() => 'res-2')
  const renewed = await runIdempotent(
    store,
    {
      scope: 'org:acme',
      actorId: 'u-1',
      requestKey: 'k-1',
      intentHash: hashB,
      nowMs: 1500,
      ttlMs: 500,
    },
    effectAfter,
  )
  expect(renewed).toEqual({ status: 'executed', resultId: 'res-2' })
  expect(effectAfter).toHaveBeenCalledTimes(1)
})

test('outbox enqueues atomically, retries with exponential backoff, and dead-letters at maxAttempts', async () => {
  const { store, rows } = memoryOutbox()
  const okEvent = enqueueOutboxEvent(
    store,
    { id: 'evt-1', type: 'issue.created', aggregateId: 'repo-1', payload: { number: 1 } },
    10_000,
  )
  enqueueOutboxEvent(
    store,
    { id: 'evt-2', type: 'issue.closed', aggregateId: 'repo-1', payload: { number: 2 } },
    10_000,
  )
  expect(Object.isFrozen(okEvent)).toBe(true)
  expect(() =>
    enqueueOutboxEvent(
      store,
      { id: 'evt-bad', type: 'INVALID', aggregateId: 'repo-1', payload: {} },
      10_000,
    ),
  ).toThrow('Invalid outbox event type')
  expect(computeBackoffMs(1, 1000, 5000)).toBe(1000)
  expect(computeBackoffMs(3, 1000, 5000)).toBe(4000)
  expect(computeBackoffMs(4, 1000, 5000)).toBe(5000)

  const summary1 = await deliverOutboxBatch(
    store,
    (evt) => {
      if (evt.id === 'evt-2') return Promise.reject(new Error('timeout'))
      return Promise.resolve()
    },
    { nowMs: 10_000, maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 5000 },
  )
  expect(summary1).toEqual({ delivered: 1, retried: 1, deadLettered: 0 })
  expect(rows.get('evt-1')?.status).toBe('delivered')
  expect(rows.get('evt-2')?.availableAtMs).toBe(11_000)

  // Before backoff elapses, nothing is claimed.
  const summaryEarly = await deliverOutboxBatch(store, () => Promise.resolve(), {
    nowMs: 10_999,
    maxAttempts: 2,
  })
  expect(summaryEarly).toEqual({ delivered: 0, retried: 0, deadLettered: 0 })

  // Second failure hits maxAttempts=2 -> dead_letter.
  const summary2 = await deliverOutboxBatch(
    store,
    () => Promise.reject(new Error('permanent_failure')),
    { nowMs: 11_000, maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 5000 },
  )
  expect(summary2).toEqual({ delivered: 0, retried: 0, deadLettered: 1 })
  expect(rows.get('evt-2')?.status).toBe('dead_letter')
  expect(rows.get('evt-2')?.lastError).toBe('permanent_failure')
})

test('rate limiter uses exact integer sliding-window math and prevents boundary bursts', async () => {
  const store = memoryRateLimit()
  const policy = { scope: 'bot:command', limit: 2, windowMs: 1000 }
  expect(await rateLimitKey(policy.scope, 'u-1')).toMatch(/^[a-f0-9]{64}$/)

  // Fill window [0, 1000) at t=900
  expect((await checkRateLimit(store, policy, 'u-1', 900)).allowed).toBe(true)
  expect((await checkRateLimit(store, policy, 'u-1', 950)).allowed).toBe(true)
  const thirdSameWindow = await checkRateLimit(store, policy, 'u-1', 980)
  expect(thirdSameWindow.allowed).toBe(false)
  expect(thirdSameWindow.retryAfterMs).toBe(20)

  // At t=1100 (100ms into next window), previousCount=2 still weighs 2 * 900 / 1000 = 1.8 -> +1 = 2.8 > 2 (DENIED!)
  const burstEdge = await checkRateLimit(store, policy, 'u-1', 1100)
  expect(burstEdge.allowed).toBe(false)
  expect(burstEdge.retryAfterMs).toBe(400) // Allowed at t=1500 when prev weight drops to 2 * 500 = 1000

  expect((await checkRateLimit(store, policy, 'u-1', 1499)).allowed).toBe(false)
  expect((await checkRateLimit(store, policy, 'u-1', 1500)).allowed).toBe(true)

  expect(() =>
    evaluateSlidingWindow(
      { windowStartMs: 0, currentCount: -1, previousCount: 0, expiresAtMs: 2000 },
      policy,
      500,
    ),
  ).toThrow('Corrupt rate-limit bucket')
})

test('audit recorder freezes entries and fails closed on sensitive summary keys', () => {
  const entries: Array<AuditEntry> = []
  const sink: AuditSink = { append: (entry) => entries.push(entry) }

  const recorded = recordAudit(
    sink,
    authedRequest,
    {
      id: 'aud-1',
      channel: 'web',
      scope: { kind: 'organization', id: 'acme' },
      action: 'repository.grant',
      outcome: 'allowed',
      target: { kind: 'repository', id: 'repo-1', revision: 3 },
      summary: { level: 'write', subjectKind: 'team' },
    },
    50_000,
  )
  expect(entries).toHaveLength(1)
  expect(Object.isFrozen(recorded)).toBe(true)
  expect(Object.isFrozen(recorded.summary)).toBe(true)
  expect(recorded.actorId).toBe('u-1')

  const anonEntry = recordAudit(
    sink,
    anonRequest,
    {
      id: 'aud-2',
      channel: 'bot',
      scope: { kind: 'system' },
      action: 'session.rejected',
      outcome: 'denied',
      target: { kind: 'session', id: 'anonymous' },
    },
    50_001,
  )
  expect(anonEntry.actorId).toBeNull()

  for (const forbiddenKey of [
    'password',
    'api_secret',
    'sessionToken',
    'cookie',
    'email',
    'phoneNumber',
    'lat',
    'lng',
    'latitude',
    'gpsCoord',
    'rawError',
    'payload',
  ]) {
    expect(() =>
      recordAudit(
        sink,
        authedRequest,
        {
          id: 'aud-bad',
          channel: 'web',
          scope: { kind: 'system' },
          action: 'account.update',
          outcome: 'allowed',
          target: { kind: 'account', id: 'u-1' },
          summary: { [forbiddenKey]: 'leak' },
        },
        50_002,
      ),
    ).toThrow('Forbidden audit summary key')
  }
})

test('storage policy rejects traversal, unsafe MIME types, anonymous callers, and excessive TTLs', async () => {
  const key = buildBlobKey('issues', 'org_acme', sampleUuid)
  expect(key).toBe('issues/org_acme/' + sampleUuid)
  expect(assertValidBlobKey(key)).toBe(key)
  expect(
    validateBlobDescriptor({
      key,
      contentType: 'APPLICATION/PDF',
      sizeBytes: 512,
      sha256: sampleSha256,
    }).contentType,
  ).toBe('application/pdf')

  for (const bad of [
    '../issues/org/' + sampleUuid,
    'issues/../' + sampleUuid,
    'issues/org/not-a-uuid',
    'BAD/org/' + sampleUuid,
    'issues/org/' + sampleUuid + '/extra',
  ]) {
    expect(() => assertValidBlobKey(bad)).toThrow()
  }

  const fakeStore: BlobStore = {
    exists: () => Promise.resolve(true),
    issueUpload: (descriptor, expiresAtMs) =>
      Promise.resolve({
        key: descriptor.key,
        uploadUrl: 'https://storage.example/upload',
        expiresAtMs,
        maxBytes: descriptor.sizeBytes,
        contentType: descriptor.contentType,
        sha256: descriptor.sha256,
      }),
    issueDownload: (k, expiresAtMs) =>
      Promise.resolve({ key: k, downloadUrl: 'https://storage.example/download', expiresAtMs }),
    remove: () => Promise.resolve(),
  }

  const upload = await requestUploadGrant(
    fakeStore,
    authedRequest,
    { key, contentType: 'application/pdf', sizeBytes: 1024, sha256: sampleSha256 },
    10_000,
    { ttlMs: 60_000 },
  )
  expect(upload.expiresAtMs).toBe(70_000)

  const download = await requestDownloadGrant(fakeStore, authedRequest, key, 10_000, 60_000)
  expect(download.downloadUrl).toBe('https://storage.example/download')

  await expect(
    requestUploadGrant(
      fakeStore,
      anonRequest,
      { key, contentType: 'application/pdf', sizeBytes: 1024, sha256: sampleSha256 },
      10_000,
    ),
  ).rejects.toThrow('Authentication required')

  for (const dangerousMime of ['text/html', 'image/svg+xml', 'application/javascript']) {
    await expect(
      requestUploadGrant(
        fakeStore,
        authedRequest,
        { key, contentType: dangerousMime, sizeBytes: 1024, sha256: sampleSha256 },
        10_000,
      ),
    ).rejects.toThrow('Unsupported blob content type')
  }

  await expect(
    requestDownloadGrant(fakeStore, authedRequest, key, 10_000, 16 * 60 * 1000),
  ).rejects.toThrow('Invalid blob grant TTL')
})

test('firebase infrastructure adapters enforce create-only audit and valid document keys', () => {
  const created: Array<{ col: string; id: string; data: unknown }> = []
  const setCalls: Array<{ col: string; id: string; data: unknown }> = []
  const fakeDb = {
    collection: (col: string) => ({
      doc: (id: string) => ({ col, id }),
    }),
  }
  const fakeTx = {
    create: (ref: { col: string; id: string }, data: unknown) => {
      created.push({ ...ref, data })
    },
    set: (ref: { col: string; id: string }, data: unknown) => {
      setCalls.push({ ...ref, data })
    },
    get: () => Promise.resolve({ exists: false, data: () => undefined }),
  }

  const sink = auditSink(fakeDb as never, fakeTx as never)
  recordAudit(
    sink,
    authedRequest,
    {
      id: 'aud-1',
      channel: 'web',
      scope: { kind: 'system' },
      action: 'policy.check',
      outcome: 'allowed',
      target: { kind: 'policy', id: 'p-1' },
    },
    1000,
  )
  expect(created).toHaveLength(1)
  expect(created[0]?.col).toBe('auditLogs')
  expect(setCalls).toHaveLength(0)

  const idem = idempotencyStore(fakeDb as never, fakeTx as never)
  idem.save(sampleSha256, {
    intentHash: sampleSha256,
    resultId: 'r-1',
    createdAtMs: 1000,
    expiresAtMs: 2000,
  })
  expect(setCalls.at(-1)?.col).toBe('idempotencyReceipts')

  const writer = outboxWriter(fakeDb as never, fakeTx as never)
  enqueueOutboxEvent(
    writer,
    { id: 'evt-1', type: 'audit.ready', aggregateId: 'a-1', payload: { ok: true } },
    1000,
  )
  expect(created.at(-1)?.col).toBe('outboxEvents')

  const rl = rateLimitStore(fakeDb as never, fakeTx as never)
  rl.save(sampleSha256, {
    windowStartMs: 0,
    currentCount: 1,
    previousCount: 0,
    expiresAtMs: 2000,
  })
  expect(setCalls.at(-1)?.col).toBe('rateLimits')

  const fakeStorage = {
    bucket: () => ({
      file: () => ({
        exists: () => Promise.resolve([false]),
        getSignedUrl: () => Promise.resolve(['https://signed.example']),
        delete: () => Promise.resolve(),
      }),
    }),
  }
  const blobs = blobStore(fakeStorage as never)
  expect(typeof blobs.issueUpload).toBe('function')
  expect(typeof outboxStore(fakeDb as never).claimDue).toBe('function')
  expect(typeof withPlatform).toBe('function')
  expect(typeof platformOutbox).toBe('function')
  expect(typeof platformStorage).toBe('function')
})
