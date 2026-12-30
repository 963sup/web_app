import { expect, test, vi } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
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
      await Promise.all(refs.map((ref) => ref.delete()))
    }
  },
  30000,
)
