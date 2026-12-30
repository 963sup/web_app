import { expect, test, vi } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { answer } from '../../src/interfaces/web/ai.server'

test('two competing requests consume at most one reservation even on upstream failure', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  const ledger = connectFirebase('demo-web-app').firestore.collection('aiReservations')
  const date = new Date().toISOString().slice(0, 10)
  const refs = [ledger.doc(date), ledger.doc(date.slice(0, 7))]
  for (const ref of refs) expect((await ref.get()).exists).toBe(false)
  const upstream = vi.fn((_url: unknown, _init?: RequestInit) =>
    Promise.resolve(Response.json({ error: { message: 'private error' } }, { status: 429 })),
  )
  try {
    vi.stubGlobal('fetch', upstream)
    for (const [key, value] of Object.entries({
      AI_PROVIDER: 'openai',
      WEB_APP_OPENAI_API_KEY: 'test-only',
      AI_ALLOW_EXTERNAL_CALLS: 'true',
      AI_DAILY_BUDGET_USD: '0.05',
      AI_MONTHLY_BUDGET_USD: '0.05',
      AI_MAX_OUTPUT_TOKENS: '128',
    }))
      vi.stubEnv(key, value)
    const run = () =>
      answer(
        new Request('https://localhost/api/ai', {
          method: 'POST',
          body: JSON.stringify({ messages: [{ role: 'user', content: 'test' }] }),
        }),
      )
    const results = await Promise.all([run(), run()])
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 429])
    const body = (await Promise.all(results.map((r) => r.text()))).join('')
    expect(body).toContain('RUN_ERROR')
    expect(body).not.toContain('private error')
    expect(upstream).toHaveBeenCalledTimes(1)
    const payload = upstream.mock.calls[0]?.[1]?.body
    if (typeof payload !== 'string') throw Error('Missing request body')
    expect(JSON.parse(payload)).toMatchObject({
      model: 'gpt-4.1-mini',
      max_output_tokens: 128,
      store: false,
    })
    for (const ref of refs) expect((await ref.get()).get('cents')).toBe(5)
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    await Promise.all(refs.map((ref) => ref.delete()))
  }
}, 30000)
