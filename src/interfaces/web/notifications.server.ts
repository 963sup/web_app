import { processClosure } from './actions.server'
import { processActivityOutboxEvent } from './activity.server'
import { notificationDelivery } from '../../modules/notifications/infrastructure/notifications-delivery.di'
import { deliverOutboxBatch } from '../../platform/execution/outbox.server'
import { firebaseOutbox } from '../../infrastructure/firebase/runtime.server'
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

/**
 * Best-effort immediate drain after a primary transaction commits durable outbox rows.
 * Failures leave pending rows intact for scheduled retry via /api/internal/notifications/flush.
 */
export async function drainOutboxAfterCommit(nowMs = Date.now(), limit = 25, followUp = false) {
  try {
    await flushNotificationOutbox(nowMs, limit)
    if (followUp) await flushNotificationOutbox(Date.now(), limit)
  } catch {
    logStartup('outbox.drain.deferred')
  }
}
