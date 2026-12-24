import fc from 'fast-check'
import { expect, test } from 'vitest'
import { recordAudit } from '../../src/platform/audit/record.server'
import { fingerprintIntent, runIdempotent } from '../../src/platform/execution/idempotency.server'
import { computeBackoffMs } from '../../src/platform/execution/outbox.server'
import { evaluateSlidingWindow } from '../../src/platform/execution/rate-limit.server'
import { buildBlobKey } from '../../src/platform/storage/policy.server'
import type { IdempotencyReceipt } from '../../src/platform/execution/idempotency.contract'
import type { RequestContext } from '../../src/platform/request/context.contract'

test('oracle: sliding-window rate limit matches independent integer capacity law and exact retryAfterMs', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 500 }),
      fc.integer({ min: 10, max: 60_000 }),
      fc.integer({ min: 0, max: 500 }),
      fc.integer({ min: 0, max: 500 }),
      fc.integer({ min: 0, max: 59_999 }),
      (limit, windowMs, previousCount, currentCount, rawOffset) => {
        const offset = rawOffset % windowMs
        const windowStartMs = 1_000_000 * windowMs
        const nowMs = windowStartMs + offset
        const bucket = {
          windowStartMs,
          currentCount,
          previousCount,
          expiresAtMs: windowStartMs + 2 * windowMs,
        }
        const policy = { scope: 'oracle', limit, windowMs }
        const { decision, nextBucket } = evaluateSlidingWindow(bucket, policy, nowMs, 1)

        // Independent invariant: previousCount * (windowEnd - now) + (currentCount + 1) * windowMs <= limit * windowMs
        const prevRemaining = windowStartMs + windowMs - nowMs
        const expectedAllowed =
          previousCount * prevRemaining + (currentCount + 1) * windowMs <= limit * windowMs

        expect(decision.allowed).toBe(expectedAllowed)
        if (expectedAllowed) {
          expect(decision.retryAfterMs).toBe(0)
          expect(nextBucket?.currentCount).toBe(currentCount + 1)
          expect(nextBucket?.previousCount).toBe(previousCount)
        } else {
          expect(nextBucket).toBeNull()
          expect(decision.retryAfterMs).toBeGreaterThanOrEqual(1)
          expect(decision.retryAfterMs).toBeLessThanOrEqual(prevRemaining)
          // At retryAfterMs - 1 within the same window, it MUST still be denied.
          if (decision.retryAfterMs > 1) {
            const justBefore = evaluateSlidingWindow(
              bucket,
              policy,
              nowMs + decision.retryAfterMs - 1,
              1,
            )
            expect(justBefore.decision.allowed).toBe(false)
          }
          // At retryAfterMs (when still in the same window), it MUST be allowed.
          if (nowMs + decision.retryAfterMs < windowStartMs + windowMs) {
            const atRetry = evaluateSlidingWindow(bucket, policy, nowMs + decision.retryAfterMs, 1)
            expect(atRetry.decision.allowed).toBe(true)
          }
        }
      },
    ),
    { numRuns: 300 },
  )
})

test('oracle: idempotency intent fingerprinting is key-order invariant and replay executes effect once', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.dictionary(
        fc.stringMatching(/^[a-z]{1,8}$/),
        fc.oneof(fc.string({ maxLength: 20 }), fc.integer({ min: -1000, max: 1000 }), fc.boolean()),
        { minKeys: 1, maxKeys: 6 },
      ),
      async (obj) => {
        const reversed = Object.fromEntries(Object.entries(obj).reverse())
        const h1 = await fingerprintIntent(obj)
        const h2 = await fingerprintIntent(reversed)
        expect(h1).toBe(h2)

        const map = new Map<string, IdempotencyReceipt>()
        const store = {
          read: (k: string) => Promise.resolve(map.get(k) ?? null),
          save: (k: string, r: IdempotencyReceipt) => {
            map.set(k, r)
          },
        }
        let calls = 0
        const first = await runIdempotent(
          store,
          { scope: 's', actorId: 'u', requestKey: 'req', intentHash: h1, nowMs: 100, ttlMs: 1000 },
          () => {
            calls += 1
            return 'id-1'
          },
        )
        const second = await runIdempotent(
          store,
          { scope: 's', actorId: 'u', requestKey: 'req', intentHash: h2, nowMs: 500, ttlMs: 1000 },
          () => {
            calls += 1
            return 'id-2'
          },
        )
        expect(calls).toBe(1)
        expect(first).toEqual({ status: 'executed', resultId: 'id-1' })
        expect(second).toEqual({ status: 'replayed', resultId: 'id-1' })
      },
    ),
    { numRuns: 50 },
  )
})

test('oracle: outbox backoff is monotonic and strictly bounded by [baseDelayMs, maxDelayMs]', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 20 }),
      fc.integer({ min: 1, max: 5_000 }),
      fc.integer({ min: 0, max: 50_000 }),
      (attempts, baseDelayMs, extraCap) => {
        const maxDelayMs = baseDelayMs + extraCap
        const value = computeBackoffMs(attempts, baseDelayMs, maxDelayMs)
        const expected = Math.min(baseDelayMs * 2 ** (attempts - 1), maxDelayMs)
        expect(value).toBe(expected)
        expect(value).toBeGreaterThanOrEqual(baseDelayMs)
        expect(value).toBeLessThanOrEqual(maxDelayMs)
        if (attempts > 1) {
          expect(value).toBeGreaterThanOrEqual(
            computeBackoffMs(attempts - 1, baseDelayMs, maxDelayMs),
          )
        }
      },
    ),
    { numRuns: 200 },
  )
})

test('oracle: audit recorder always rejects forbidden sensitive keys regardless of casing', () => {
  const req: RequestContext = Object.freeze({
    requestId: 'r-1',
    principal: Object.freeze({ userId: 'u-1' }),
  })
  const sink = { append: () => {} }
  const forbidden = fc.constantFrom(
    'secret',
    'token',
    'password',
    'cookie',
    'email',
    'phone',
    'latitude',
    'longitude',
    'payload',
  )
  fc.assert(
    fc.property(
      fc.stringMatching(/^[a-zA-Z]{0,6}$/),
      forbidden,
      fc.boolean(),
      (prefix, word, upper) => {
        const key = (prefix ? prefix + '_' : '') + (upper ? word.toUpperCase() : word)
        expect(() =>
          recordAudit(
            sink,
            req,
            {
              id: 'a-1',
              channel: 'web',
              scope: { kind: 'system' },
              action: 'org.update',
              outcome: 'allowed',
              target: { kind: 'org', id: 'acme' },
              summary: { [key]: 'x' },
            },
            100,
          ),
        ).toThrow('Forbidden audit summary key')
      },
    ),
    { numRuns: 100 },
  )
})

test('oracle: storage blob keys always decompose into 3 safe segments without traversal', () => {
  const uuidV4 = '22222222-2222-4222-8222-222222222222'
  fc.assert(
    fc.property(
      fc.stringMatching(/^[a-z][a-z0-9-]{1,15}$/),
      fc.stringMatching(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,20}$/),
      (ns, owner) => {
        const key = buildBlobKey(ns, owner, uuidV4)
        const parts = key.split('/')
        expect(parts).toEqual([ns, owner, uuidV4])
        expect(key.includes('..')).toBe(false)
        expect(/\s/.test(key)).toBe(false)
      },
    ),
    { numRuns: 150 },
  )
})
