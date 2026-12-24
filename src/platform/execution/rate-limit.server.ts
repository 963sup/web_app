import type {
  RateLimitBucket,
  RateLimitDecision,
  RateLimitPolicy,
  RateLimitStore,
} from './rate-limit.contract'

const maxLimit = 1_000_000
const maxWindowMs = 86_400_000

function safeSegment(value: string, label: string, maxLength: number) {
  const trimmed = value.trim()
  if (
    !trimmed ||
    trimmed !== value ||
    trimmed.length > maxLength ||
    trimmed.includes('/') ||
    trimmed.includes('\0')
  )
    throw new Error('Invalid ' + label)
  return trimmed
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

function validatePolicy(policy: RateLimitPolicy) {
  const scope = safeSegment(policy.scope, 'rate-limit scope', 120)
  if (!Number.isSafeInteger(policy.limit) || policy.limit < 1 || policy.limit > maxLimit)
    throw new Error('Invalid rate-limit limit')
  if (
    !Number.isSafeInteger(policy.windowMs) ||
    policy.windowMs < 1 ||
    policy.windowMs > maxWindowMs
  )
    throw new Error('Invalid rate-limit window')
  return { scope, limit: policy.limit, windowMs: policy.windowMs }
}

export function evaluateSlidingWindow(
  bucket: RateLimitBucket | null,
  policy: RateLimitPolicy,
  nowMs: number,
  cost = 1,
): Readonly<{ decision: RateLimitDecision; nextBucket: RateLimitBucket | null }> {
  const { limit, windowMs } = validatePolicy(policy)
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new Error('Invalid timestamp')
  if (!Number.isSafeInteger(cost) || cost < 1 || cost > limit)
    throw new Error('Invalid rate-limit cost')

  const windowStartMs = Math.floor(nowMs / windowMs) * windowMs
  const windowEndMs = windowStartMs + windowMs
  const prevRemainingMs = windowEndMs - nowMs

  let currentCount = 0
  let previousCount = 0
  if (bucket) {
    if (
      !Number.isSafeInteger(bucket.windowStartMs) ||
      !Number.isSafeInteger(bucket.currentCount) ||
      !Number.isSafeInteger(bucket.previousCount) ||
      bucket.currentCount < 0 ||
      bucket.previousCount < 0
    )
      throw new Error('Corrupt rate-limit bucket')
    if (bucket.windowStartMs === windowStartMs) {
      currentCount = bucket.currentCount
      previousCount = bucket.previousCount
    } else if (bucket.windowStartMs === windowStartMs - windowMs) {
      previousCount = bucket.currentCount
    }
  }

  // Exact integer sliding-window inequality (zero floating-point drift):
  // previousCount * prevRemainingMs + (currentCount + cost) * windowMs <= limit * windowMs
  const weightedAfter = previousCount * prevRemainingMs + (currentCount + cost) * windowMs
  const capacity = limit * windowMs

  if (weightedAfter <= capacity) {
    const nextCurrent = currentCount + cost
    const remaining = Math.floor((capacity - weightedAfter) / windowMs)
    const nextBucket: RateLimitBucket = Object.freeze({
      windowStartMs,
      currentCount: nextCurrent,
      previousCount,
      expiresAtMs: windowEndMs + windowMs,
    })
    return Object.freeze({
      decision: Object.freeze({
        allowed: true,
        limit,
        remaining,
        resetAtMs: windowEndMs,
        retryAfterMs: 0,
      }),
      nextBucket,
    })
  }

  let retryAfterMs: number
  if (currentCount + cost > limit || previousCount === 0) {
    retryAfterMs = prevRemainingMs
  } else {
    const allowedPrevWeight = (limit - currentCount - cost) * windowMs
    const maxPrevRemaining = Math.floor(allowedPrevWeight / previousCount)
    retryAfterMs = Math.max(1, prevRemainingMs - maxPrevRemaining)
  }

  const currentWeighted = previousCount * prevRemainingMs + currentCount * windowMs
  const remaining = Math.max(0, Math.floor((capacity - currentWeighted) / windowMs))
  return Object.freeze({
    decision: Object.freeze({
      allowed: false,
      limit,
      remaining,
      resetAtMs: windowEndMs,
      retryAfterMs,
    }),
    nextBucket: null,
  })
}

export async function rateLimitKey(scope: string, subject: string): Promise<string> {
  const cleanScope = safeSegment(scope, 'rate-limit scope', 120)
  const cleanSubject = safeSegment(subject, 'rate-limit subject', 160)
  return sha256Hex(cleanScope + '\0' + cleanSubject)
}

export async function checkRateLimit(
  store: RateLimitStore,
  policy: RateLimitPolicy,
  subject: string,
  nowMs: number,
  cost = 1,
): Promise<RateLimitDecision> {
  const { scope } = validatePolicy(policy)
  const key = await rateLimitKey(scope, subject)
  const current = await store.read(key)
  const { decision, nextBucket } = evaluateSlidingWindow(current, policy, nowMs, cost)
  if (nextBucket) store.save(key, nextBucket)
  return decision
}
