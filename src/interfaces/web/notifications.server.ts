import { processActivityOutboxEvent } from './activity.server'
import { notificationDelivery } from '../../modules/notifications/infrastructure/notifications-delivery.di'
import { deliverOutboxBatch } from '../../platform/execution/outbox.server'
import { firebaseOutbox } from '../../infrastructure/firebase/runtime.server'
import { logStartup } from '../../infrastructure/observability/logging.server'

export async function flushNotificationOutbox(nowMs = Date.now(), limit = 25) {
  const deliver = notificationDelivery()
  return deliverOutboxBatch(
    firebaseOutbox(),
    (event) =>
      event.type.startsWith('activity.')
        ? processActivityOutboxEvent(event, nowMs)
        : deliver(event),
    { nowMs, limit },
  )
}

/**
 * Best-effort immediate drain after a primary transaction commits durable outbox rows.
 * Failures leave pending rows intact for scheduled retry via /api/internal/notifications/flush.
 */
export async function drainOutboxAfterCommit(nowMs = Date.now(), limit = 25) {
  try {
    await flushNotificationOutbox(nowMs, limit)
  } catch {
    logStartup('outbox.drain.deferred')
  }
}
