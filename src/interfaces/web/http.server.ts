import { answer } from './ai.server'
import { manage } from './governance.server'
import { salaryBandOperation, workforceOperation } from './operations.server'
import { flushNotificationOutbox } from './notifications.server'
import { workspace } from './workspace.server'
import { current, enforceRateLimit, exchange, logout } from './identity.server'
import { verifyLogin } from './provider.server'

import { receiveLineWebhook } from '../line/webhook/receive.server'
import { receiveTelegramWebhook } from '../telegram/webhook/receive.server'

const name = '__Host-web-app'
const FLUSH_RATE_LIMIT = { scope: 'outbox.flush', limit: 10, windowMs: 60_000 }
const WEBHOOK_LINE_LIMIT = { scope: 'webhook.line', limit: 120, windowMs: 60_000 }
const WEBHOOK_TELEGRAM_LIMIT = { scope: 'webhook.telegram', limit: 120, windowMs: 60_000 }
const AUTH_EXCHANGE_LIMIT = { scope: 'auth.exchange', limit: 20, windowMs: 60_000 }
const AUTH_LOGOUT_LIMIT = { scope: 'auth.logout', limit: 30, windowMs: 60_000 }

function clientSubject(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',', 1)[0]?.trim() ?? ''
  const clean = forwarded.replaceAll('/', '').replaceAll('\0', '').slice(0, 120)
  return clean || 'unknown'
}

function cookie(token: string) {
  return (
    name +
    '=' +
    token +
    '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' +
    (token ? '604800' : '0')
  )
}
function json(data: unknown, status = 200, token?: string, extraHeaders?: Record<string, string>) {
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (token !== undefined) headers.set('Set-Cookie', cookie(token))
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v)
  }
  return Response.json(data, { status, headers })
}
function tooManyRequests(retryAfterMs: number) {
  return json(null, 429, undefined, {
    'Retry-After': String(Math.max(1, Math.ceil(retryAfterMs / 1000))),
  })
}
export async function identityRequest(request: Request) {
  const url = new URL(request.url)
  try {
    if (request.method !== 'POST') return json(null, 405)
    if (url.pathname === '/api/internal/notifications/flush') {
      const secret = process.env.WEB_APP_OUTBOX_SECRET
      if (!secret || request.headers.get('x-outbox-secret') !== secret) return json(null, 403)
      const limit = await enforceRateLimit(FLUSH_RATE_LIMIT, 'flush')
      if (!limit.allowed) return tooManyRequests(limit.retryAfterMs)
      return json(await flushNotificationOutbox())
    }
    if (url.pathname !== '/api/identity' && url.pathname !== '/api/ai') {
      const provider = url.pathname.split('/').pop() ?? ''
      if (provider !== 'line' && provider !== 'telegram') throw Error('Invalid webhook')
      const limit = await enforceRateLimit(
        provider === 'line' ? WEBHOOK_LINE_LIMIT : WEBHOOK_TELEGRAM_LIMIT,
        clientSubject(request),
      )
      if (!limit.allowed) return tooManyRequests(limit.retryAfterMs)
      const raw = await request.text()
      if (provider === 'line') return json(await receiveLineWebhook(raw, request.headers))
      return json(await receiveTelegramWebhook(raw, request.headers))
    }
    const origin = process.env.WEB_APP_ORIGIN
    const contentType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase()
    if (
      !origin ||
      request.headers.get('origin') !== origin ||
      !origin.startsWith('https://') ||
      contentType !== 'application/json'
    )
      return json(null, 403)
    const token =
      request.headers
        .get('cookie')
        ?.match(/(?:^|;\s*)__Host-web-app=([a-f0-9-]{72})(?:;|$)/)?.[1] ?? null
    if (url.pathname === '/api/ai') {
      if (!token) return json(null, 401)
      const user = await current(token)
      if (!user) return json(null, 401)
      const rate = await enforceRateLimit(
        { scope: 'ai.chat', limit: 6, windowMs: 60000 },
        user.userId,
      )
      if (!rate.allowed) return tooManyRequests(rate.retryAfterMs)
      return await answer(request)
    }
    const { action, provider, credential, operation } = await request.json()
    if (action === 'salaryBand' && token) return json(await salaryBandOperation(token, operation))
    if (action === 'workforce' && token) return json(await workforceOperation(token, operation))
    if (action === 'manage' && token) {
      if (!operation || typeof operation !== 'object') return json(null, 400)
      const result = await manage(token, operation)
      return json(result, 200, 'signedOut' in result && result.signedOut ? '' : undefined)
    }
    if (action === 'workspace' && token) {
      if (!operation || typeof operation !== 'object') return json(null, 400)
      return json(await workspace(token, operation))
    }
    if (action === 'current') {
      const view = token ? await current(token) : null
      return json(view, 200, token && !view ? '' : undefined)
    }
    if (action === 'logout') {
      const limit = await enforceRateLimit(AUTH_LOGOUT_LIMIT, clientSubject(request))
      if (!limit.allowed) return tooManyRequests(limit.retryAfterMs)
      if (token) await logout(token)
      return json(null, 200, '')
    }
    if (action !== 'login' && action !== 'register' && action !== 'bind') return json(null, 400)
    const limit = await enforceRateLimit(AUTH_EXCHANGE_LIMIT, clientSubject(request))
    if (!limit.allowed) return tooManyRequests(limit.retryAfterMs)
    const proof = await verifyLogin(provider, credential)
    const result = await exchange(action, proof, token)
    return json({ userId: result.userId }, 200, result.token)
  } catch {
    return json(null, 403)
  }
}
