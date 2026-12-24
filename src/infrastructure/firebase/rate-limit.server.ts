import type { Database, Transaction } from './admin.server'
import type { RateLimitBucket, RateLimitStore } from '../../platform/execution/rate-limit.port'

const hex64 = /^[a-f0-9]{64}$/

function safeDocKey(key: string) {
  if (!hex64.test(key)) throw new Error('Invalid rate-limit doc key')
  return key
}

function restoreBucket(raw: Record<string, unknown>): RateLimitBucket {
  if (
    typeof raw.windowStartMs !== 'number' ||
    !Number.isSafeInteger(raw.windowStartMs) ||
    typeof raw.currentCount !== 'number' ||
    !Number.isSafeInteger(raw.currentCount) ||
    raw.currentCount < 0 ||
    typeof raw.previousCount !== 'number' ||
    !Number.isSafeInteger(raw.previousCount) ||
    raw.previousCount < 0 ||
    typeof raw.expiresAtMs !== 'number' ||
    !Number.isSafeInteger(raw.expiresAtMs)
  )
    throw new Error('Corrupt rate-limit bucket')
  return Object.freeze({
    windowStartMs: raw.windowStartMs,
    currentCount: raw.currentCount,
    previousCount: raw.previousCount,
    expiresAtMs: raw.expiresAtMs,
  })
}

export function rateLimitStore(db: Database, tx: Transaction): RateLimitStore {
  const buckets = db.collection('rateLimits')
  return {
    async read(key) {
      const snapshot = await tx.get(buckets.doc(safeDocKey(key)))
      if (!snapshot.exists) return null
      const data = snapshot.data()
      if (!data) throw new Error('Corrupt rate-limit bucket')
      return restoreBucket(data)
    },
    save(key, bucket) {
      tx.set(buckets.doc(safeDocKey(key)), {
        ...bucket,
        expiresAt: new Date(bucket.expiresAtMs),
      })
    },
  }
}
