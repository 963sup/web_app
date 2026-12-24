import { notificationDelivery } from '../../modules/notifications/infrastructure/notifications-delivery.di'
import { deliverOutboxBatch } from '../../platform/execution/outbox.server'
import { firebaseOutbox } from '../../infrastructure/firebase/runtime.server'

export async function flushNotificationOutbox(nowMs = Date.now(), limit = 25) {
  const deliver = notificationDelivery()
  return deliverOutboxBatch(firebaseOutbox(), deliver, { nowMs, limit })
}
