import { verifyLogin } from '../../src/composition/server/provider.server'
import { expect, test, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import { identityRequest } from '../../src/interfaces/app/identity.server'
import { getServices } from '../../src/composition/server/root.server'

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
      const db = getServices().firestore
      for (const name of ['identities', 'sessions', 'proofs']) {
        const docs = await db.collection(name).where('userId', '==', uid).get()
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
      await db.collection('accounts').doc(uid).delete()
    }
  }
}, 30000)

test('Firebase Auth emulator validates Google identity and rejects disabled users', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const response = await fetch(
    'http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        postBody: new URLSearchParams({
          providerId: 'google.com',
          id_token: JSON.stringify({
            sub: crypto.randomUUID(),
            email: crypto.randomUUID() + '@example.invalid',
            email_verified: true,
          }),
        }).toString(),
        requestUri: 'http://localhost',
        returnSecureToken: true,
      }),
    },
  )
  expect(response.ok).toBe(true)
  const { idToken, localId } = await response.json()
  const auth = getServices().auth
  try {
    expect((await verifyLogin('firebase', idToken)).subject).toBe(localId)
    await auth.updateUser(localId, { disabled: true })
    await expect(verifyLogin('firebase', idToken)).rejects.toThrow()
  } finally {
    await auth.deleteUser(localId)
  }
}, 30000)
