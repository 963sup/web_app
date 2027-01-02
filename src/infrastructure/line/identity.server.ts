export async function lineIdentity(raw: string, channel: string, now: number) {
  if (!channel) throw Error('Missing channel')
  const response = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    body: new URLSearchParams({ id_token: raw, client_id: channel }),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw Error('Invalid proof')
  const result = await response.json()
  if (
    result.iss !== 'https://access.line.me' ||
    result.aud !== channel ||
    typeof result.sub !== 'string' ||
    !Number.isSafeInteger(result.exp) ||
    !Number.isSafeInteger(result.iat) ||
    result.exp * 1000 <= now ||
    result.iat * 1000 > now + 30000 ||
    now - result.iat * 1000 >= 300000
  )
    throw Error('Invalid identity')
  return { provider: 'line' as const, issuer: channel, subject: String(result.sub), proof: raw }
}
export async function verifyLineWebhook(raw: string, signature: string, secret: string) {
  if (!secret || !signature) return false
  let decoded: Uint8Array<ArrayBuffer>
  try {
    const binary = atob(signature)
    decoded = new Uint8Array(new ArrayBuffer(binary.length))
    for (let i = 0; i < binary.length; i++) decoded[i] = binary.charCodeAt(i)
  } catch {
    return false
  }
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  return crypto.subtle.verify('HMAC', key, decoded, encoder.encode(raw))
}

type LineTextEvent = {
  eventType: 'text'
  chatType: 'direct' | 'group'
  chatId: string
  userId: string | null
  messageId: string
  replyToken: string
  text: string
}

type LineLeaveEvent = {
  eventType: 'leave'
  chatId: string
}

type LineEvent = LineTextEvent | LineLeaveEvent

type RawMentionee = {
  index?: unknown
  length?: unknown
  type?: unknown
  userId?: unknown
  isSelf?: unknown
}

function stripBotMentions(text: string, mentionees: unknown, destination: string): string | null {
  if (!Array.isArray(mentionees)) return null
  const ranges: Array<{ start: number; end: number }> = []
  let matched = false
  for (const rawItem of mentionees as Array<unknown>) {
    if (!rawItem || typeof rawItem !== 'object') continue
    const item = rawItem as RawMentionee
    if (item.type !== 'user') continue
    if (item.isSelf !== true && item.userId !== destination) continue
    matched = true
    if (
      typeof item.index === 'number' &&
      typeof item.length === 'number' &&
      Number.isSafeInteger(item.index) &&
      Number.isSafeInteger(item.length) &&
      item.index >= 0 &&
      item.length > 0 &&
      item.index + item.length <= text.length
    ) {
      ranges.push({ start: item.index, end: item.index + item.length })
    }
  }
  if (!matched) return null
  ranges.sort((a, b) => b.start - a.start)
  let cleaned = text
  let floor = cleaned.length
  for (const range of ranges) {
    if (range.end > floor) continue
    cleaned = cleaned.slice(0, range.start) + ' ' + cleaned.slice(range.end)
    floor = range.start
  }
  return cleaned.trim()
}

function lineEntries(raw: string, destination: string): Array<unknown> {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw Error('Invalid webhook')
  }
  if (!body || typeof body !== 'object') throw Error('Invalid webhook')
  const payload = body as { destination?: unknown; events?: unknown }
  if (payload.destination !== destination) throw Error('Invalid destination')
  return Array.isArray(payload.events) ? payload.events : []
}
export function extractLineEvents(raw: string, destination: string): Array<LineEvent> {
  const extracted: Array<LineEvent> = []
  for (const entry of lineEntries(raw, destination)) {
    if (!entry || typeof entry !== 'object') continue
    const event = entry as {
      type?: unknown
      replyToken?: unknown
      source?: { type?: unknown; userId?: unknown; groupId?: unknown; roomId?: unknown }
      message?: {
        id?: unknown
        type?: unknown
        text?: unknown
        mention?: { mentionees?: unknown }
      }
    }
    const source = event.source
    if (!source) continue
    if (event.type === 'leave' && (source.type === 'group' || source.type === 'room')) {
      const chatId = source.type === 'group' ? source.groupId : source.roomId
      if (typeof chatId === 'string' && chatId) {
        extracted.push({ eventType: 'leave', chatId })
      }
      continue
    }
    if (event.type !== 'message') continue
    if (typeof event.replyToken !== 'string' || !event.replyToken) continue
    if (
      !event.message ||
      typeof event.message.text !== 'string' ||
      typeof event.message.id !== 'string' ||
      !event.message.id
    )
      continue
    if (event.message.type !== undefined && event.message.type !== 'text') continue
    if (source.type === 'user') {
      if (typeof source.userId !== 'string' || !source.userId) continue
      extracted.push({
        eventType: 'text',
        chatType: 'direct',
        chatId: source.userId,
        userId: source.userId,
        messageId: event.message.id,
        replyToken: event.replyToken,
        text: event.message.text,
      })
      continue
    }
    if (source.type === 'group' || source.type === 'room') {
      const chatId = source.type === 'group' ? source.groupId : source.roomId
      if (typeof chatId !== 'string' || !chatId) continue
      const stripped = stripBotMentions(
        event.message.text,
        event.message.mention?.mentionees,
        destination,
      )
      if (stripped === null) continue
      extracted.push({
        eventType: 'text',
        chatType: 'group',
        chatId,
        userId: typeof source.userId === 'string' && source.userId ? source.userId : null,
        messageId: event.message.id,
        replyToken: event.replyToken,
        text: stripped,
      })
    }
  }
  return extracted
}

export async function replyStatus(accessToken: string, replyToken: string, text: string) {
  const safeText = text.length > 4800 ? text.slice(0, 4797) + '...' : text
  const reply = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      replyToken,
      messages: [{ type: 'text', text: safeText }],
    }),
  })
  if (!reply.ok) throw Error('Reply failed')
}
