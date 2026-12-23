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
    result.iat * 1000 > now ||
    now - result.iat * 1000 >= 300000
  )
    throw Error('Invalid identity')
  return { provider: 'line' as const, issuer: channel, subject: String(result.sub), proof: raw }
}
export async function verifyLineWebhook(raw: string, signature: string, secret: string) {
  if (!secret || !signature) return false
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  return crypto.subtle.verify(
    'HMAC',
    key,
    Uint8Array.from(atob(signature), (c) => c.charCodeAt(0)),
    encoder.encode(raw),
  )
}

export async function replyStatus(accessToken: string, replyToken: string, active: boolean) {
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
      messages: [{ type: 'text', text: active ? '帳號已啟用' : '請先登入並綁定帳號' }],
    }),
  })
  if (!reply.ok) throw Error('Reply failed')
}
