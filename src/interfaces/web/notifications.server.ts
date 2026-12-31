import { processClosure } from './actions.server'
import { processActivityOutboxEvent } from './activity.server'
import { notificationDelivery } from '../../modules/notifications/infrastructure/notifications-delivery.di'
import { deliverOutboxBatch } from '../../platform/execution/outbox.server'
import { outboxWriter } from '../../infrastructure/firebase/outbox.server'
import { firebaseOutbox, firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { logStartup } from '../../infrastructure/observability/logging.server'

export async function flushNotificationOutbox(nowMs = Date.now(), limit = 25) {
  const deliver = notificationDelivery()
  return deliverOutboxBatch(
    firebaseOutbox(),
    async (event) => {
      if (event.type === 'actions.milestone.closed') {
        await processClosure(event)
        return
      }
      if (event.type.startsWith('activity.')) return processActivityOutboxEvent(event, nowMs)
      return deliver(event)
    },
    { nowMs, limit },
  )
}

type TransactionArgs = Parameters<Parameters<typeof firebaseTransaction>[0]>
type Writer = ReturnType<typeof outboxWriter>

// The transaction can replay the entire callback. Only its committed return value escapes.
export async function withOutboxTransaction<T>(
  now: number,
  run: (db: TransactionArgs[0], tx: TransactionArgs[1], writer: Writer) => Promise<T>,
) {
  const committed = await firebaseTransaction(async (db, tx) => {
    let dirty = false,
      followUp = false
    const writer = outboxWriter(db, tx)
    const result = await run(db, tx, {
      enqueue(event) {
        writer.enqueue(event)
        dirty = true
        if (event.type === 'actions.milestone.closed') followUp = true
      },
    })
    return { result, dirty, followUp }
  })
  if (committed.dirty) {
    try {
      await flushNotificationOutbox(now)
      if (committed.followUp) await flushNotificationOutbox(Date.now())
    } catch {
      // Durable rows remain available for the scheduled worker.
      logStartup('outbox.drain.deferred')
    }
  }
  return committed.result
}
