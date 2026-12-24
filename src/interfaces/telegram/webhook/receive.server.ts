import { optional, required } from '../../../infrastructure/config/identity.server'
import { executeBotMessage } from '../../app/server/bot.server'

export async function receiveTelegramWebhook(raw: string, headers: Headers) {
  const origin = optional('ORIGIN')
  if (headers.get('x-telegram-bot-api-secret-token') !== required('TELEGRAM_WEBHOOK_SECRET'))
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
