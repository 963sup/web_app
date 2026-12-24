import { optional } from '../../infrastructure/config/identity.server'
import { pushLineMessage } from '../../infrastructure/line/push.server'
import { pushTelegramMessage } from '../../infrastructure/telegram/push.server'
import { deliverOutboxBatch } from '../../platform/execution/outbox.server'
import { platformOutbox } from './root.server'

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

export async function flushNotificationOutbox(nowMs = Date.now(), limit = 25) {
  const lineToken = optional('LINE_ACCESS_TOKEN')
  const telegramToken = optional('TELEGRAM_BOT_TOKEN')
  const origin = optional('ORIGIN')

  return deliverOutboxBatch(
    platformOutbox(),
    async (event) => {
      const parsed = JSON.parse(event.payload) as DeliveryPayload
      const subject = typeof parsed.subject === 'string' ? parsed.subject : ''
      const text = typeof parsed.text === 'string' ? parsed.text : ''
      const url = buildDeepLink(origin, parsed.deepLinkPath)

      if (event.type === 'notifications.deliver.line') {
        await pushLineMessage(lineToken, subject, text, event.id, url)
        return
      }
      if (event.type === 'notifications.deliver.telegram') {
        await pushTelegramMessage(telegramToken, subject, text, url)
        return
      }
      throw Error('Unsupported notification outbox type')
    },
    { nowMs, limit },
  )
}
