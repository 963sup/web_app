import { verifyLogin } from '../../src/interfaces/web/provider.server'
import { expect, test, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import { identityRequest } from '../../src/interfaces/web/http.server'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('Telegram login through HTTP, trusted cookie, replay, private bot and logout', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const origin = 'https://demo.invalid'
  const token = '123:demo-only'
  const id = Math.floor(Math.random() * 1e9) + 1
  const user = JSON.stringify({ id })
  const auth_date = String(Math.floor(Date.now() / 1000))
  const secret = createHmac('sha256', 'WebAppData').update(token).digest()
  const hash = createHmac('sha256', secret)
    .update('auth_date=' + auth_date + '\nuser=' + user)
    .digest('hex')
  const credential = new URLSearchParams({ user, hash, auth_date }).toString()
  const send = (action: string, cookie = '', source = origin) =>
    identityRequest(
      new Request(origin + '/api/identity', {
        method: 'POST',
        headers: { origin: source, cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ provider: 'telegram', action, credential, userId: 'forged' }),
      }),
    )
  const bot = (key: string) =>
    identityRequest(
      new Request(origin + '/api/hooks/telegram', {
        method: 'POST',
        headers: { 'x-telegram-bot-api-secret-token': key },
        body: JSON.stringify({
          message: { chat: { id, type: 'private' }, from: { id }, text: '/me' },
        }),
      }),
    )
  vi.stubEnv('WEB_APP_ORIGIN', origin)
  vi.stubEnv('WEB_APP_TELEGRAM_BOT_TOKEN', token)
  vi.stubEnv('WEB_APP_TELEGRAM_WEBHOOK_SECRET', 'demo-only')
  let uid = ''
  try {
    expect((await send('register', '', 'https://other.invalid')).status).toBe(403)
    const response = await send('register')
    expect(response.status).toBe(200)
    uid = (await response.json()).userId
    expect(uid).not.toBe('forged')
    const cookie = response.headers.get('set-cookie') ?? ''
    expect(cookie).toContain('HttpOnly; Secure; SameSite=Lax')
    expect((await send('register')).status).toBe(403)
    expect(await (await send('current', cookie)).json()).toEqual({
      userId: uid,
      providers: ['telegram'],
    })
    expect((await bot('wrong')).status).toBe(403)
    expect((await (await bot('demo-only')).json()).text).toBe('帳號已啟用')
    expect((await send('logout', cookie)).headers.get('set-cookie')).toContain('Max-Age=0')
    expect(await (await send('current', cookie)).json()).toBeNull()
  } finally {
    vi.unstubAllEnvs()
    if (uid) {
      const db = connectFirebase('demo-web-app').firestore
      for (const name of ['identities', 'sessions', 'proofs']) {
        const docs = await db.collection(name).where('userId', '==', uid).get()
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
      await db.collection('accounts').doc(uid).delete()
    }
  }
}, 30000)

test('Google registration and login preserve binding, rotate sessions and reject revoked or disabled identities', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const origin = 'https://demo.invalid'
  const sub = crypto.randomUUID()
  const email = sub + '@example.invalid'
  async function signIn() {
    const response = await fetch(
      'http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          postBody: new URLSearchParams({
            providerId: 'google.com',
            id_token: JSON.stringify({
              sub,
              email,
              email_verified: true,
            }),
          }).toString(),
          requestUri: 'http://localhost',
          returnSecureToken: true,
        }),
      },
    )
    expect(response.ok).toBe(true)

    return response.json() as Promise<{ idToken: string; localId: string }>
  }
  const send = (action: string, credential = '', cookie = '') =>
    identityRequest(
      new Request(origin + '/api/identity', {
        method: 'POST',
        headers: { origin, cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ action, credential, provider: 'firebase' }),
      }),
    )
  const { auth, firestore: db } = connectFirebase('demo-web-app')
  const { idToken, localId } = await signIn()
  vi.stubEnv('WEB_APP_ORIGIN', origin)
  let uid = ''
  const records = (name: string) => db.collection(name).where('userId', '==', uid).get()
  try {
    expect((await verifyLogin('firebase', idToken)).subject === localId).toBe(true)
    const registered = await send('register', idToken)
    expect(registered.status).toBe(200)
    uid = (await registered.json()).userId
    const first = registered.headers.get('set-cookie') ?? ''
    expect(first.startsWith('__Host-web-app=')).toBe(true)
    expect(first.includes('Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800')).toBe(true)
    const cookie = first.split(';')[0]
    const matches = async (value: string) => {
      const view = await (await send('current', '', value)).json()
      expect(view?.userId === uid).toBe(true)
      expect(view.providers).toEqual(['firebase'])
    }
    await matches(cookie)
    expect((await send('login', idToken)).status).toBe(403)
    await new Promise((resolve) => setTimeout(resolve, 1100))
    const next = await signIn()
    const login = await send('login', next.idToken, cookie)
    expect(login.status).toBe(200)
    expect((await login.json()).userId === uid).toBe(true)
    const rotated = (login.headers.get('set-cookie') ?? '').split(';')[0]
    expect(rotated !== cookie).toBe(true)
    expect(await (await send('current', '', cookie)).json()).toBeNull()
    await matches(rotated)
    expect((await records('identities')).size).toBe(1)
    expect((await records('sessions')).size).toBe(1)
    const account = await db.collection('accounts').doc(uid).get()
    expect(account.get('bindings').length).toBe(1)
    expect(account.get('bindings')[0].identity.subject === localId).toBe(true)
    await send('logout', '', rotated)
    expect(await (await send('current', '', rotated)).json()).toBeNull()
    await new Promise((resolve) => setTimeout(resolve, 1100))
    await auth.revokeRefreshTokens(localId)
    await expect(verifyLogin('firebase', next.idToken)).rejects.toMatchObject({
      code: 'auth/id-token-revoked',
    })
    const fresh = await signIn()
    await auth.updateUser(localId, { disabled: true })
    await expect(verifyLogin('firebase', fresh.idToken)).rejects.toMatchObject({
      code: 'auth/user-disabled',
    })
    expect((await send('login', fresh.idToken)).status).toBe(403)
    expect((await records('sessions')).size).toBe(0)
  } finally {
    vi.unstubAllEnvs()
    await auth.deleteUser(localId)
    if (uid) {
      for (const name of ['identities', 'sessions', 'proofs']) {
        const docs = await records(name)
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
      await db.collection('accounts').doc(uid).delete()
    }
  }
}, 30000)
