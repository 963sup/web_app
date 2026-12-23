import { getServices } from './root.server'
import { required } from '../../infrastructure/config/identity.server'
import {
  lineIdentity,
  replyStatus,
  verifyLineWebhook,
} from '../../infrastructure/line/identity.server'
import { telegramIdentity } from '../../infrastructure/telegram/identity.server'
import { botAccount } from './identity.server'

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
        age < 0 ||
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
  if (provider === 'line') {
    if (
      !(await verifyLineWebhook(
        raw,
        headers.get('x-line-signature') ?? '',
        required('LINE_CHANNEL_SECRET'),
      ))
    )
      throw Error('Invalid signature')
    const body = JSON.parse(raw)
    if (body.destination !== required('LINE_DESTINATION')) throw Error('Invalid destination')
    for (const event of body.events) {
      if (
        event.type !== 'message' ||
        event.source?.type !== 'user' ||
        event.message?.text !== '/me' ||
        !event.source.userId
      )
        continue
      const active = await botAccount('line', required('LINE_CHANNEL_ID'), event.source.userId)
      await replyStatus(required('LINE_ACCESS_TOKEN'), event.replyToken, active)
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
    message.text !== '/me' ||
    !Number.isSafeInteger(message.from?.id) ||
    message.from.id !== message.chat.id
  )
    return {}
  const active = await botAccount(
    'telegram',
    required('TELEGRAM_BOT_TOKEN').split(':')[0],
    String(message.from.id),
  )
  return {
    method: 'sendMessage',
    chat_id: message.chat.id,
    text: active ? '帳號已啟用' : '請先登入並綁定帳號',
  }
}
