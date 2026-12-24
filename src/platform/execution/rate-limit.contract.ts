export type RateLimitPolicy = Readonly<{
  scope: string
  limit: number
  windowMs: number
}>

export type RateLimitBucket = Readonly<{
  windowStartMs: number
  currentCount: number
  previousCount: number
  expiresAtMs: number
}>

export type RateLimitDecision = Readonly<{
  allowed: boolean
  limit: number
  remaining: number
  resetAtMs: number
  retryAfterMs: number
}>

export type RateLimitStore = {
  read: (key: string) => Promise<RateLimitBucket | null>
  save: (key: string, bucket: RateLimitBucket) => void
}
