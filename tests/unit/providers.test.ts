import { expect, test, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import { telegramIdentity } from '../../src/infrastructure/telegram/identity.server'
import { lineIdentity, verifyLineWebhook } from '../../src/infrastructure/line/identity.server'

test('signed Telegram proof, freshness with clock skew and duplicate fields', async () => {
  const token = '123:test'
  const user = '{"id":423}'
  const secret = createHmac('sha256', 'WebAppData').update(token).digest()
  const hash = createHmac('sha256', secret)
    .update('auth_date=1000\nuser=' + user)
    .digest('hex')
  const raw = new URLSearchParams({ user, hash, auth_date: '1000' }).toString()
  expect((await telegramIdentity(raw, token, 970000)).subject).toBe('423')
  expect((await telegramIdentity(raw, token, 1299999)).subject).toBe('423')
  for (const bad of [raw + '&user=bad', raw.replace('423', '424'), raw + '&other=1'])
    await expect(telegramIdentity(bad, token, 1000000)).rejects.toThrow()
  for (const time of [969999, 1300000])
    await expect(telegramIdentity(raw, token, time)).rejects.toThrow()
})
test('LINE audience, clock skew, expiration and raw webhook integrity', async () => {
  const claims = { aud: '12', sub: 'U1', iss: 'https://access.line.me', iat: 1000, exp: 1200 }
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(claims)))
  try {
    expect((await lineIdentity('token', '12', 970000)).subject).toBe('U1')
    expect((await lineIdentity('token', '12', 1000000)).subject).toBe('U1')
    await expect(lineIdentity('token', '12', 969999)).rejects.toThrow()
    await expect(lineIdentity('token', '13', 1000000)).rejects.toThrow()
    await expect(lineIdentity('token', '12', 1200000)).rejects.toThrow()
  } finally {
    vi.unstubAllGlobals()
  }
  const signed = createHmac('sha256', 'secret').update('{}').digest('base64')
  expect(await verifyLineWebhook('{}', signed, 'secret')).toBe(true)
  expect(await verifyLineWebhook('{ }', signed, 'secret')).toBe(false)
})
