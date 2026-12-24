import type { OutboxEvent } from '../../../platform/execution/outbox.contract'
import type { NotificationChannelPushPort } from '../ports/notifications-delivery.ports'

type DeliveryPayload = {
  provider?: unknown
  subject?: unknown
  text?: unknown
  deepLinkPath?: unknown
}

function buildDeepLink(origin: string, path: unknown): string | undefined {
  if (typeof path !== 'string' || !path.startsWith('/')) return undefined
  if (!origin) return undefined
  return origin.replace(/\/+$/, '') + path
}

export async function deliverNotificationEvent(
  push: NotificationChannelPushPort,
  origin: string,
  event: OutboxEvent,
) {
  const parsed = JSON.parse(event.payload) as DeliveryPayload
  const subject = typeof parsed.subject === 'string' ? parsed.subject : ''
  const text = typeof parsed.text === 'string' ? parsed.text : ''
  const url = buildDeepLink(origin, parsed.deepLinkPath)

  if (event.type === 'notifications.deliver.line') {
    await push.line(subject, text, event.id, url)
    return
  }
  if (event.type === 'notifications.deliver.telegram') {
    await push.telegram(subject, text, url)
    return
  }
  throw Error('Unsupported notification outbox type')
}
