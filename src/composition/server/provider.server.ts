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
        typeof event.message?.text !== 'string' ||
        !event.source.userId
      )
        continue
      const active = await respond(
        'line',
        required('LINE_CHANNEL_ID'),
        event.source.userId,
        event.message.text,
        event.message.id,
      )
      if (!active) continue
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
    typeof message.text !== 'string' ||
    !Number.isSafeInteger(message.from?.id) ||
    message.from.id !== message.chat.id
  )
    return {}
  const active = await respond(
    'telegram',
    required('TELEGRAM_BOT_TOKEN').split(':')[0],
    String(message.from.id),
    message.text,
    String(message.message_id),
  )
  if (!active) return {}
  return {
    method: 'sendMessage',
    chat_id: message.chat.id,
    text: active,
  }
}
async function respond(
  provider: 'line' | 'telegram',
  issuer: string,
  subject: string,
  text: string,
  messageId: string,
) {
  const [verb, org] = text.trim().split(/\s+/)
  const actions = new Map([
    ['目前狀態', 'status'],
    ['出勤', 'history'],
    ['休息', 'pause'],
    ['結束休息', 'resume'],
    ['取消移動', 'abort'],
  ])
  if (['簽到', '簽退', '移動', '抵達'].includes(verb))
    return '請開啟 Mini App 的「出勤與地點」完成定位。'
  const action = actions.get(verb)
  if (!action && text !== '/me') return ''
  if (action && (!org || !messageId || messageId === 'undefined')) return '請輸入指令及組織代號'
  try {
    const result = await botAccount(
      provider,
      issuer,
      subject,
      action ? { action, org, id: provider + '-' + subject + '-' + messageId } : undefined,
    )
    return typeof result === 'string' ? result : result ? '帳號已啟用' : '請先登入並綁定帳號'
  } catch {
    return '請確認組織、指派與出勤狀態'
  }
}
