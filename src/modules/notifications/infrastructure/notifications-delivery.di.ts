import { optional } from '../../../infrastructure/config/identity.server'
import { pushLineMessage } from '../../../infrastructure/line/push.server'
import { pushTelegramMessage } from '../../../infrastructure/telegram/push.server'
import { deliverNotificationEvent } from '../adapters/notifications-delivery.inbound'
import type { NotificationChannelPushPort } from '../ports/notifications-delivery.ports'
import type { OutboxEvent } from '../../../platform/execution/outbox.contract'

export function notificationDelivery() {
  const lineToken = optional('LINE_ACCESS_TOKEN')
  const telegramToken = optional('TELEGRAM_BOT_TOKEN')
  const origin = optional('ORIGIN')
  const push: NotificationChannelPushPort = {
    line: (subject, text, eventId, url) => pushLineMessage(lineToken, subject, text, eventId, url),
    telegram: (subject, text, url) => pushTelegramMessage(telegramToken, subject, text, url),
  }
  return (event: OutboxEvent) => deliverNotificationEvent(push, origin, event)
}
