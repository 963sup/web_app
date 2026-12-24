import { manage, salaryBandOperation, workforceOperation } from './governance.server'
import { flushNotificationOutbox } from './notifications.server'
import { workspace } from './workspace.server'
import { current, exchange, logout } from './identity.server'
import { verifyLogin } from './provider.server'

import { receiveLineWebhook } from '../line/webhook/receive.server'
import { receiveTelegramWebhook } from '../telegram/webhook/receive.server'

const name = '__Host-web-app'
function cookie(token: string) {
  return (
    name +
    '=' +
    token +
    '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' +
    (token ? '604800' : '0')
  )
}
function json(data: unknown, status = 200, token?: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (token !== undefined) headers.set('Set-Cookie', cookie(token))
  return Response.json(data, { status, headers })
}
export async function identityRequest(request: Request) {
  const url = new URL(request.url)
  try {
    if (request.method !== 'POST') return json(null, 405)
    if (url.pathname === '/api/internal/notifications/flush') {
      const secret = process.env.WEB_APP_OUTBOX_SECRET
      if (!secret || request.headers.get('x-outbox-secret') !== secret) return json(null, 403)
      return json(await flushNotificationOutbox())
    }
    if (url.pathname !== '/api/identity') {
      const provider = url.pathname.split('/').pop() ?? ''
      const raw = await request.text()
      if (provider === 'line') return json(await receiveLineWebhook(raw, request.headers))
      if (provider === 'telegram') return json(await receiveTelegramWebhook(raw, request.headers))
      throw Error('Invalid webhook')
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
      if (token) await logout(token)
      return json(null, 200, '')
    }
    if (action !== 'login' && action !== 'register' && action !== 'bind') return json(null, 400)
    const proof = await verifyLogin(provider, credential)
    const result = await exchange(action, proof, token)
    return json({ userId: result.userId }, 200, result.token)
  } catch {
    return json(null, 403)
  }
}
