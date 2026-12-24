import { getServices } from './root.server'
import { optional, required } from '../../../infrastructure/config/identity.server'
import {
  extractLineEvents,
  lineIdentity,
  replyStatus,
  verifyLineWebhook,
} from '../../../infrastructure/line/identity.server'
import { telegramIdentity } from '../../../infrastructure/telegram/identity.server'
import { clearBotGroup, executeBotMessage } from './bot.server'

export async function verifyLogin(provider: string, raw: string) {
  if (!raw || typeof raw !== 'string' || raw.length > 16384) throw Error('Invalid credentials')
  switch (provider) {
    case 'line':
      return lineIdentity(raw, required('LINE_CHANNEL_ID'), Date.now())
    case 'telegram':
      return telegramIdentity(raw, required('TELEGRAM_BOT_TOKEN'), Date.now())
    case 'firebase': {
      const result = await getServices().auth.verifyIdToken(raw, true)
      const age = Date.now() - result.auth_time * 1000
      if (
        result.firebase.sign_in_provider !== 'google.com' ||
        !Number.isSafeInteger(age) ||
        age < -30000 ||
        age >= 300000
      )
        throw Error('Reauthenticate')
      return { provider: 'firebase' as const, issuer: result.aud, subject: result.uid, proof: raw }
    }
    default:
      throw Error('Unknown provider')
  }
}
export async function botStatus(provider: string, raw: string, headers: Headers) {
  const origin = optional('ORIGIN')
  if (provider === 'line') {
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
  if (
    provider !== 'telegram' ||
    headers.get('x-telegram-bot-api-secret-token') !== required('TELEGRAM_WEBHOOK_SECRET')
  )
    throw Error('Invalid webhook')
  const { message } = JSON.parse(raw)
  if (
    message?.chat?.type !== 'private' ||
    typeof message.text !== 'string' ||
    !Number.isSafeInteger(message.from?.id) ||
    message.from.id !== message.chat.id
  )
    return {}
  const reply = await executeBotMessage({
    provider: 'telegram',
    issuer: required('TELEGRAM_BOT_TOKEN').split(':')[0],
    subject: String(message.from.id),
    chatType: 'direct',
    chatId: String(message.chat.id),
    messageId: String(message.message_id),
    text: message.text,
    origin,
  })
  if (!reply) return {}
  return {
    method: 'sendMessage',
    chat_id: message.chat.id,
    text: reply,
  }
}
