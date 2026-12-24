import { optional, required } from '../../../infrastructure/config/identity.server'
import {
  extractLineEvents,
  replyStatus,
  verifyLineWebhook,
} from '../../../infrastructure/line/identity.server'
import { clearBotGroup, executeBotMessage } from '../../app/server/bot.server'

export async function receiveLineWebhook(raw: string, headers: Headers) {
  const origin = optional('ORIGIN')
  if (
    !(await verifyLineWebhook(
      raw,
      headers.get('x-line-signature') ?? '',
      required('LINE_CHANNEL_SECRET'),
    ))
  )
    throw Error('Invalid signature')
  const events = extractLineEvents(raw, required('LINE_DESTINATION'))
  const issuer = required('LINE_CHANNEL_ID')
  const accessToken = required('LINE_ACCESS_TOKEN')
  for (const event of events) {
    if (event.eventType === 'leave') {
      await clearBotGroup('line', event.chatId)
      continue
    }
    const reply = await executeBotMessage({
      provider: 'line',
      issuer,
      subject: event.userId,
      chatType: event.chatType,
      chatId: event.chatId,
      messageId: event.messageId,
      text: event.text,
      origin,
    })
    if (!reply) continue
    await replyStatus(accessToken, event.replyToken, reply)
  }
  return {}
}
