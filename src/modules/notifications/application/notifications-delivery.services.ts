import type { OutboxEvent, OutboxWriter } from '../../../platform/execution/outbox.contract'
import type { ChannelDeliveryTask } from '../domain/notifications-notification.policies'

function safeOutboxId(dedupeKey: string): string {
  return dedupeKey.replaceAll('/', '_').replaceAll('\0', '').slice(0, 160)
}

export function enqueueDeliveryTask(outbox: OutboxWriter, task: ChannelDeliveryTask, now: number) {
  const event: OutboxEvent = Object.freeze({
    id: safeOutboxId(task.dedupeKey),
    type: 'notifications.deliver.' + task.provider,
    aggregateId: task.notificationId,
    payload: JSON.stringify({
      provider: task.provider,
      issuer: task.issuer,
      subject: task.subject,
      recipientId: task.recipientId,
      notificationId: task.notificationId,
      reason: task.reason,
      text: task.text,
      deepLinkPath: task.deepLinkPath,
    }),
    status: 'pending',
    attempts: 0,
    createdAtMs: now,
    availableAtMs: now,
    deliveredAtMs: null,
    lastError: null,
  })
  outbox.enqueue(event)
}
