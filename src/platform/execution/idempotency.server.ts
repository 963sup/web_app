import { safeSegment, sha256Hex, validTime } from './execution-values.server'
import type { IdempotencyOutcome, IdempotencyStore } from './idempotency.contract'

const hex64 = /^[a-f0-9]{64}$/
const defaultTtlMs = 24 * 60 * 60 * 1000
const maxTtlMs = 30 * 24 * 60 * 60 * 1000

function validTtl(ttlMs: number) {
  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0 || ttlMs > maxTtlMs)
    throw new Error('Invalid idempotency TTL')
  return ttlMs
}

function canonicalize(value: unknown): string {
  if (value === null) return 'null'
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite intent value')
    return JSON.stringify(Object.is(value, -0) ? 0 : value)
  }
  if (Array.isArray(value)) return '[' + value.map((item) => canonicalize(item)).join(',') + ']'
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
    return (
      '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalize(record[key])).join(',') + '}'
    )
  }
  throw new Error('Unsupported intent value')
}

export async function fingerprintIntent(intent: unknown): Promise<string> {
  return sha256Hex(canonicalize(intent))
}

export async function idempotencyKey(
  scope: string,
  actorId: string,
  requestKey: string,
): Promise<string> {
  const cleanScope = safeSegment(scope, 'idempotency scope', 120)
  const cleanActor = safeSegment(actorId, 'idempotency actor', 128)
  const cleanRequest = safeSegment(requestKey, 'idempotency key', 128)
  return sha256Hex(cleanScope + '\0' + cleanActor + '\0' + cleanRequest)
}

export async function runIdempotent(
  store: IdempotencyStore,
  input: Readonly<{
    scope: string
    actorId: string
    requestKey: string
    intentHash: string
    nowMs: number
    ttlMs?: number
  }>,
  execute: () => Promise<string> | string,
): Promise<IdempotencyOutcome> {
  const now = validTime(input.nowMs, 'timestamp')
  const ttl = validTtl(input.ttlMs ?? defaultTtlMs)
  if (!hex64.test(input.intentHash)) throw new Error('Invalid intent hash')
  const key = await idempotencyKey(input.scope, input.actorId, input.requestKey)
  const existing = await store.read(key)
  if (existing && now < existing.expiresAtMs) {
    if (existing.intentHash !== input.intentHash) throw new Error('Idempotency conflict')
    return Object.freeze({ status: 'replayed' as const, resultId: existing.resultId })
  }
  const resultId = safeSegment(await execute(), 'result ID', 200)
  store.save(
    key,
    Object.freeze({
      intentHash: input.intentHash,
      resultId,
      createdAtMs: now,
      expiresAtMs: now + ttl,
    }),
  )
  return Object.freeze({ status: 'executed' as const, resultId })
}
