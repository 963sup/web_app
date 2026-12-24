import { deliverNotificationEvent } from '../../../modules/notifications/adapters/notifications-delivery.inbound'
import type { NotificationChannelPushPort } from '../../../modules/notifications/ports/notifications-delivery.ports'
import { optional } from '../../../infrastructure/config/identity.server'
import { pushLineMessage } from '../../../infrastructure/line/push.server'
import { pushTelegramMessage } from '../../../infrastructure/telegram/push.server'
import { deliverOutboxBatch } from '../../../platform/execution/outbox.server'
import { platformOutbox } from './root.server'

export async function flushNotificationOutbox(nowMs = Date.now(), limit = 25) {
  const lineToken = optional('LINE_ACCESS_TOKEN')
  const telegramToken = optional('TELEGRAM_BOT_TOKEN')
  const origin = optional('ORIGIN')
  const push: NotificationChannelPushPort = {
    line: (subject, text, eventId, url) => pushLineMessage(lineToken, subject, text, eventId, url),
    telegram: (subject, text, url) => pushTelegramMessage(telegramToken, subject, text, url),
  }

  return deliverOutboxBatch(
    platformOutbox(),
    (event) => deliverNotificationEvent(push, origin, event),
    { nowMs, limit },
  )
}
