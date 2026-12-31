import { expect, test, vi } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { reserveUsage } from '../../src/infrastructure/firebase/ai-usage.server'
import { answer } from '../../src/interfaces/web/ai.server'

test.each([
  [false, false],
  [false, true],
  [true, true],
])(
  'Box %s, monthly only %s: two competing requests consume at most one reservation even on upstream failure',
  async (box, monthlyOnly) => {
    expect(process.env.WEB_APP_ENV).toBe('local')
    expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
    expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
    const receipts = connectFirebase('demo-web-app')
      .firestore.collection('aiUsage')
      .where('task', '==', 'inbox')
    const existing = new Set((await receipts.get()).docs.map((d) => d.id))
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
        AI_MODEL: 'gpt-6.3-astra',
        AI_INBOX_REASONING_EFFORT: 'medium',
        AI_INBOX_MAX_OUTPUT_TOKENS: '1024',
        AI_USE_BOX_KEY: String(box),
        OPENAI_API_KEY: box ? 'test-only' : '',
        WEB_APP_OPENAI_API_KEY: box ? '' : 'test-only',
        AI_ALLOW_EXTERNAL_CALLS: 'true',
        AI_DAILY_BUDGET_USD: monthlyOnly ? 'off' : '0.05',
        AI_MONTHLY_BUDGET_USD: '0.05',
        AI_MAX_OUTPUT_TOKENS: '1024',
      }))
        vi.stubEnv(key, value)
      const run = () =>
        answer(
          new Request('https://localhost/api/ai', {
            method: 'POST',
            headers: { 'x-ai-task': 'inbox' },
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
        model: 'gpt-6.3-astra',
        max_output_tokens: 1024,
        reasoning: { effort: 'medium' },
        stream: true,
        store: false,
      })
      expect((await refs[0].get()).get('units')).toBe(monthlyOnly ? undefined : 461200)
      expect((await refs[1].get()).get('units')).toBe(461200)
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
      await Promise.all(
        (await receipts.get()).docs.filter((d) => !existing.has(d.id)).map((d) => d.ref.delete()),
      )
      await Promise.all(refs.map((ref) => ref.delete()))
    }
  },
  30000,
)

test('failed daily settlement rolls back monthly debit; concurrent retries settle exactly once', async () => {
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  const db = connectFirebase('demo-web-app').firestore
  const date = new Date().toISOString().slice(0, 10)
  const ledger = db.collection('aiReservations')
  const month = ledger.doc(date.slice(0, 7))
  const day = ledger.doc(date)
  const task = crypto.randomUUID()
  const receipts = db.collection('aiUsage').where('task', '==', task)
  const usage = {
    status: 'completed' as const,
    input: 1,
    cached: 0,
    written: 0,
    output: 0,
    reasoning: 0,
  }
  for (const row of await db.getAll(month, day)) expect(row.exists).toBe(false)
  try {
    await day.set({ units: 100000 })
    expect(await reserveUsage(1, 1, task, 'low', 16, 1000)).toBeNull()
    expect((await month.get()).exists).toBe(false)
    expect((await receipts.get()).empty).toBe(true)
    await day.delete()
    const settle = await reserveUsage(1, 1, task, 'low', 16, 1000)
    if (!settle) throw Error('missing reservation')
    await day.set({ units: 999 })
    await expect(settle(usage, 80)).rejects.toThrow('Invalid ledger')
    expect((await month.get()).get('units')).toBe(1000)
    expect((await receipts.get()).docs.map((d) => d.get('status'))).toEqual(['pending'])
    await day.set({ units: 1000 })
    await Promise.all([settle(usage, 80), settle(usage, 80)])
    await settle(usage, 160)
    for (const row of await db.getAll(month, day)) expect(row.get('units')).toBe(80)
    expect((await receipts.get()).docs.map((d) => d.get('cost'))).toEqual([80])
  } finally {
    const created = await receipts.get()
    await Promise.all([month.delete(), day.delete(), ...created.docs.map((d) => d.ref.delete())])
  }
}, 30000)
