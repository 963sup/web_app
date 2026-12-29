import type { Database, Transaction } from './admin.server'
import type {
  OutboxEvent,
  OutboxStatus,
  OutboxStore,
  OutboxWriter,
} from '../../platform/execution/outbox.port'

const statuses = new Set<OutboxStatus>(['pending', 'delivered', 'dead_letter'])

function safeDocId(id: string) {
  if (!id || id.includes('/') || id.length > 160) throw new Error('Invalid outbox doc ID')
  return id
}

function restoreEvent(id: string, raw: Record<string, unknown>): OutboxEvent {
  if (
    typeof raw.type !== 'string' ||
    typeof raw.aggregateId !== 'string' ||
    typeof raw.payload !== 'string' ||
    typeof raw.status !== 'string' ||
    !statuses.has(raw.status as OutboxStatus) ||
    typeof raw.attempts !== 'number' ||
    !Number.isSafeInteger(raw.attempts) ||
    raw.attempts < 0 ||
    typeof raw.createdAtMs !== 'number' ||
    !Number.isSafeInteger(raw.createdAtMs) ||
    typeof raw.availableAtMs !== 'number' ||
    !Number.isSafeInteger(raw.availableAtMs) ||
    (raw.deliveredAtMs !== null &&
      (typeof raw.deliveredAtMs !== 'number' || !Number.isSafeInteger(raw.deliveredAtMs))) ||
    (raw.lastError !== null && typeof raw.lastError !== 'string')
  )
    throw new Error('Corrupt outbox event')
  return Object.freeze({
    id,
    type: raw.type,
    aggregateId: raw.aggregateId,
    payload: raw.payload,
    status: raw.status as OutboxStatus,
    attempts: raw.attempts,
    createdAtMs: raw.createdAtMs,
    availableAtMs: raw.availableAtMs,
    deliveredAtMs: raw.deliveredAtMs,
    lastError: raw.lastError,
  })
}

export function outboxWriter(db: Database, tx: Transaction): OutboxWriter {
  const events = db.collection('outboxEvents')
  return {
    enqueue(event) {
      tx.create(events.doc(safeDocId(event.id)), event)
    },
  }
}

const defaultLeaseMs = 30_000

export function outboxStore(db: Database): OutboxStore {
  const events = db.collection('outboxEvents')
  return {
    enqueue(event) {
      void events.doc(safeDocId(event.id)).create(event)
    },
    async claimDue(nowMs, limit) {
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(
          events
            .where('status', '==', 'pending')
            .where('availableAtMs', '<=', nowMs)
            .orderBy('availableAtMs', 'asc')
            .limit(limit),
        )
        const claimed: Array<OutboxEvent> = []
        for (const doc of snap.docs) {
          const event = restoreEvent(doc.id, doc.data())
          tx.update(doc.ref, { availableAtMs: nowMs + defaultLeaseMs })
          claimed.push(event)
        }
        return claimed
      })
    },
    async markDelivered(id, deliveredAtMs) {
      await events.doc(safeDocId(id)).update({
        status: 'delivered',
        deliveredAtMs,
        lastError: null,
      })
    },
    async markRetry(id, attempts, nextAvailableAtMs, errorCode) {
      await events.doc(safeDocId(id)).update({
        attempts,
        availableAtMs: nextAvailableAtMs,
        lastError: errorCode,
      })
    },
    async markDeadLetter(id, attempts, errorCode) {
      await events.doc(safeDocId(id)).update({
        status: 'dead_letter',
        attempts,
        lastError: errorCode,
      })
    },
  }
}
