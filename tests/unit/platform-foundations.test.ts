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
import { auditReader, auditSink } from '../../src/infrastructure/firebase/audit.server'
import { resolveGovernanceAuditAction } from '../../src/interfaces/web/governance-audit.server'
import { idempotencyStore } from '../../src/infrastructure/firebase/idempotency.server'
import { outboxStore, outboxWriter } from '../../src/infrastructure/firebase/outbox.server'
import { rateLimitStore } from '../../src/infrastructure/firebase/rate-limit.server'
import { firebaseOutbox } from '../../src/infrastructure/firebase/runtime.server'
import type { AuditEntry, AuditSink } from '../../src/platform/audit/sink.contract'
import type {
  IdempotencyReceipt,
  IdempotencyStore,
} from '../../src/platform/execution/idempotency.contract'
import type {
  OutboxEvent,
  OutboxStore,
  OutboxWriter,
} from '../../src/platform/execution/outbox.contract'
import type {
  RateLimitBucket,
  RateLimitStore,
} from '../../src/platform/execution/rate-limit.contract'
import type { RequestContext } from '../../src/platform/request/context.contract'

const authedRequest: RequestContext = Object.freeze({
  requestId: 'req-1',
  principal: Object.freeze({ userId: 'u-1' }),
})
const anonRequest: RequestContext = Object.freeze({
  requestId: 'req-anon',
  principal: null,
})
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

function memoryOutbox(): { store: OutboxStore & OutboxWriter; rows: Map<string, OutboxEvent> } {
  const rows = new Map<string, OutboxEvent>()
  const store: OutboxStore & OutboxWriter = {
    enqueue: (event) => {
      if (rows.has(event.id)) throw new Error('Already exists')
      rows.set(event.id, event)
    },
    claimDue: (nowMs, limit) =>
      Promise.resolve(
        [...rows.values()]
          .filter((e) => e.status === 'pending' && e.availableAtMs <= nowMs)
          .sort((a, b) => a.availableAtMs - b.availableAtMs)
          .slice(0, limit)
          .map((event) => ({ event, lease: event.id })),
      ),
    settle: ({ event }, outcome) => {
      if (rows.get(event.id) !== event) return Promise.resolve(false)
      rows.set(event.id, { ...event, ...outcome })
      return Promise.resolve(true)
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
  expect(typeof outboxStore(fakeDb as never).claimDue).toBe('function')
  expect(typeof firebaseOutbox).toBe('function')
})

test('governance audit allowlist fails closed on read-only actions and maps semantic mutations', () => {
  expect(resolveGovernanceAuditAction('enterprise', 'roster')).toBeNull()
  expect(resolveGovernanceAuditAction('enterprise', 'affiliationCandidates')).toBeNull()
  expect(resolveGovernanceAuditAction('enterprise', 'teamCandidates')).toBeNull()
  expect(resolveGovernanceAuditAction('enterprise', 'details')).toBeNull()
  expect(resolveGovernanceAuditAction('enterprise', 'mine')).toBeNull()
  expect(resolveGovernanceAuditAction('repository', 'grantChoices')).toBeNull()
  expect(resolveGovernanceAuditAction('repository', 'access')).toBeNull()
  expect(resolveGovernanceAuditAction('repository', 'list')).toBeNull()
  expect(resolveGovernanceAuditAction('team', 'roster')).toBeNull()
  expect(resolveGovernanceAuditAction('team', 'candidates')).toBeNull()
  expect(resolveGovernanceAuditAction('members', undefined)).toBeNull()
  expect(resolveGovernanceAuditAction('enterprise', 'addOwner')).toBe('enterprise.owner-added')
  expect(resolveGovernanceAuditAction('enterprise', 'removeOwner')).toBe('enterprise.owner-removed')
  expect(resolveGovernanceAuditAction('enterprise', 'approve')).toBe('enterprise.org-approved')
  expect(resolveGovernanceAuditAction('repository', 'visibility')).toBe(
    'repository.visibility-changed',
  )
  expect(resolveGovernanceAuditAction('invite', undefined)).toBe('organization.member-invited')
  expect(resolveGovernanceAuditAction('team', 'promote')).toBe('organization.team-member-promoted')
})

test('auditReader enforces bounded limits, safe scope IDs, and skips malformed entries', async () => {
  let capturedLimit = 0
  const validDoc = {
    id: 'aud-1',
    data: () => ({
      id: 'aud-1',
      requestId: 'req-1',
      actorId: 'u-1',
      channel: 'web',
      scope: { kind: 'enterprise', id: 'acme' },
      action: 'enterprise.owner-added',
      outcome: 'allowed',
      target: { kind: 'enterprise', id: 'acme' },
      occurredAtMs: 1234,
      summary: { org: 'ops', nested: { ignore: true } },
    }),
  }
  const badDoc = {
    id: 'aud-bad',
    data: () => ({ action: 'missing-fields' }),
  }
  const fakeQuery = {
    where: () => fakeQuery,
    orderBy: () => fakeQuery,
    limit: (n: number) => {
      capturedLimit = n
      return fakeQuery
    },
    get: () => Promise.resolve({ docs: [validDoc, badDoc] }),
  }
  const fakeDb = { collection: () => fakeQuery }

  const entries = await auditReader(fakeDb as never).list({
    scopeKind: 'enterprise',
    scopeId: 'acme',
    limit: 500,
  })
  expect(capturedLimit).toBe(50)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({
    id: 'aud-1',
    action: 'enterprise.owner-added',
    summary: { org: 'ops' },
  })
  await expect(
    auditReader(fakeDb as never).list({ scopeKind: 'enterprise', scopeId: 'bad/id' }),
  ).rejects.toThrow('Invalid audit doc ID')
})

test('lost delivery acknowledgement never schedules a second settlement', async () => {
  const { store } = memoryOutbox()
  enqueueOutboxEvent(
    store,
    { id: 'ack', type: 'issue.closed', aggregateId: 'repo', payload: {} },
    100,
  )
  const deliveries: Array<string> = []
  const send = (e: OutboxEvent) => {
    deliveries.push(e.id)
    return Promise.resolve()
  }
  const settle = vi.fn(store.settle).mockRejectedValueOnce(Error('ack lost'))
  await expect(deliverOutboxBatch({ ...store, settle }, send, { nowMs: 100 })).rejects.toThrow(
    'ack lost',
  )
  expect(settle).toHaveBeenCalledTimes(1)
  expect(settle.mock.calls[0][1].status).toBe('delivered')
  await deliverOutboxBatch(store, send, { nowMs: 200000 })
  expect(deliveries).toEqual(['ack', 'ack'])
})

test('a superseded claim cannot report delivery or retry', async () => {
  const { store } = memoryOutbox()
  for (const id of ['a', 'b'])
    enqueueOutboxEvent(store, { id, type: 'issue.closed', aggregateId: 'repo', payload: {} }, 100)
  const summary = await deliverOutboxBatch(
    { ...store, settle: () => Promise.resolve(false) },
    (e) => (e.id === 'a' ? Promise.resolve() : Promise.reject(Error('offline'))),
    { nowMs: 100 },
  )
  expect(summary).toEqual({ delivered: 0, retried: 0, deadLettered: 0 })
})
