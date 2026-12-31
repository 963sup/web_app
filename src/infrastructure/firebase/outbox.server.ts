import type { Database, Transaction } from './admin.server'
import type {
  OutboxClaim,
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
    async claimDue(nowMs, limit) {
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(
          events
            .where('status', '==', 'pending')
            .where('availableAtMs', '<=', nowMs)
            .orderBy('availableAtMs', 'asc')
            .limit(limit),
        )
        const claimed: Array<OutboxClaim> = []
        for (const doc of snap.docs) {
          const event = restoreEvent(doc.id, doc.data())
          const lease = crypto.randomUUID()
          tx.update(doc.ref, { lease, availableAtMs: nowMs + defaultLeaseMs })
          claimed.push({ lease, event })
        }
        return claimed
      })
    },

    async settle({ event, lease }, outcome) {
      const ref = events.doc(safeDocId(event.id))
      return db.runTransaction(async (tx) => {
        const current = (await tx.get(ref)).data()
        if (!current || current.status !== 'pending' || current.lease !== lease) return false
        tx.update(ref, { ...outcome, lease: null })
        return true
      })
    },
  }
}
