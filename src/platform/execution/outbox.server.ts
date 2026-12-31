import type { OutboxEvent, OutboxInput, OutboxStore, OutboxWriter } from './outbox.contract'

const eventTypePattern = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*){1,3}$/
const maxPayloadLength = 16_384
const defaultBatchLimit = 25
const maxBatchLimit = 100
const defaultMaxAttempts = 5
const defaultBaseDelayMs = 1_000
const defaultMaxDelayMs = 60_000

function safeId(value: string, label: string) {
  const trimmed = value.trim()
  if (
    !trimmed ||
    trimmed !== value ||
    trimmed.length > 160 ||
    trimmed.includes('/') ||
    trimmed.includes('\0')
  )
    throw new Error('Invalid ' + label)
  return trimmed
}

function validTime(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid ' + label)
  return value
}

function safeErrorCode(error: unknown) {
  const raw = error instanceof Error ? error.message : 'delivery_failed'
  const clean = raw
    .replaceAll(/[^a-zA-Z0-9 _.:-]/g, ' ')
    .trim()
    .slice(0, 120)
  return clean || 'delivery_failed'
}

export function computeBackoffMs(
  attempts: number,
  baseDelayMs = defaultBaseDelayMs,
  maxDelayMs = defaultMaxDelayMs,
): number {
  if (!Number.isSafeInteger(attempts) || attempts < 1) throw new Error('Invalid attempts')
  if (!Number.isSafeInteger(baseDelayMs) || baseDelayMs <= 0) throw new Error('Invalid base delay')
  if (!Number.isSafeInteger(maxDelayMs) || maxDelayMs < baseDelayMs)
    throw new Error('Invalid max delay')
  const exponent = Math.min(attempts - 1, 30)
  const delay = baseDelayMs * 2 ** exponent
  return Math.min(delay, maxDelayMs)
}

export function enqueueOutboxEvent(
  writer: OutboxWriter,
  input: OutboxInput,
  nowMs: number,
): OutboxEvent {
  const now = validTime(nowMs, 'timestamp')
  const availableAtMs =
    input.availableAtMs === undefined ? now : validTime(input.availableAtMs, 'availableAtMs')
  if (availableAtMs < now) throw new Error('Invalid availableAtMs')
  const id = safeId(input.id, 'outbox event ID')
  if (!eventTypePattern.test(input.type)) throw new Error('Invalid outbox event type')
  const aggregateId = safeId(input.aggregateId, 'aggregate ID')
  const rawPayload: unknown = input.payload
  if (typeof rawPayload !== 'object' || rawPayload === null || Array.isArray(rawPayload))
    throw new Error('Invalid outbox payload')
  const payload = JSON.stringify(rawPayload)
  if (!payload || payload.length > maxPayloadLength) throw new Error('Outbox payload too large')
  const event: OutboxEvent = Object.freeze({
    id,
    type: input.type,
    aggregateId,
    payload,
    status: 'pending',
    attempts: 0,
    createdAtMs: now,
    availableAtMs,
    deliveredAtMs: null,
    lastError: null,
  })
  writer.enqueue(event)
  return event
}

export async function deliverOutboxBatch(
  store: OutboxStore,
  deliver: (event: OutboxEvent) => Promise<void>,
  options: Readonly<{
    nowMs: number
    limit?: number
    maxAttempts?: number
    baseDelayMs?: number
    maxDelayMs?: number
  }>,
): Promise<Readonly<{ delivered: number; retried: number; deadLettered: number }>> {
  const now = validTime(options.nowMs, 'timestamp')
  const limit = options.limit ?? defaultBatchLimit
  const maxAttempts = options.maxAttempts ?? defaultMaxAttempts
  const baseDelayMs = options.baseDelayMs ?? defaultBaseDelayMs
  const maxDelayMs = options.maxDelayMs ?? defaultMaxDelayMs
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxBatchLimit)
    throw new Error('Invalid outbox batch limit')
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20)
    throw new Error('Invalid max attempts')

  const due = await store.claimDue(now, limit)
  let delivered = 0
  let retried = 0
  let deadLettered = 0

  for (const claim of due) {
    const { event } = claim
    if (event.status !== 'pending' || event.availableAtMs > now) continue
    try {
      await deliver(event)
    } catch (error) {
      const attempts = event.attempts + 1
      const lastError = safeErrorCode(error)
      if (attempts >= maxAttempts) {
        if (await store.settle(claim, { status: 'dead_letter', attempts, lastError }))
          deadLettered++
      } else {
        const availableAtMs = now + computeBackoffMs(attempts, baseDelayMs, maxDelayMs)
        if (await store.settle(claim, { status: 'pending', attempts, availableAtMs, lastError }))
          retried++
      }
      continue
    }
    // A lost acknowledgement is not a delivery failure. Leave the lease to expire.
    if (await store.settle(claim, { status: 'delivered', deliveredAtMs: now, lastError: null }))
      delivered++
  }
  return Object.freeze({ delivered, retried, deadLettered })
}
