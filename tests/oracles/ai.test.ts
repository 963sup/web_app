import { afterEach, expect, it, vi } from 'vitest'
import { nextReservation } from '../../src/infrastructure/firebase/ai-usage.server'
import { answer } from '../../src/interfaces/web/ai.server'
import { identityRequest } from '../../src/interfaces/web/http.server'

function request(content = 'hello') {
  return new Request('https://localhost/api/ai', {
    method: 'POST',
    headers: { Origin: 'https://localhost', 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content }] }),
  })
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
it('rejects anonymous AI requests before any provider call', async () => {
  vi.stubEnv('WEB_APP_ORIGIN', 'https://localhost')
  expect((await identityRequest(request())).status).toBe(401)
})
it('never calls the network for disabled, invalid or mock requests', async () => {
  const network = vi.fn(() => {
    throw Error('network forbidden')
  })
  vi.stubGlobal('fetch', network)
  vi.stubEnv('WEB_APP_ENV', 'local')
  vi.stubEnv('AI_PROVIDER', 'openai')
  vi.stubEnv('AI_USE_BOX_KEY', 'false')
  vi.stubEnv('AI_ALLOW_EXTERNAL_CALLS', 'false')
  vi.stubEnv('WEB_APP_OPENAI_API_KEY', 'test-only')
  vi.stubEnv('AI_DAILY_BUDGET_USD', '1')
  vi.stubEnv('AI_MONTHLY_BUDGET_USD', '10')
  vi.stubEnv('AI_MAX_OUTPUT_TOKENS', '512')
  expect((await answer(request())).status).toBe(503)
  vi.stubEnv('AI_ALLOW_EXTERNAL_CALLS', 'true')
  vi.stubEnv('OPENAI_API_KEY', 'unrelated-agent-key')
  vi.stubEnv('WEB_APP_OPENAI_API_KEY', '')
  expect((await answer(request())).status).toBe(503)
  vi.stubEnv('WEB_APP_OPENAI_API_KEY', 'test-only')
  vi.stubEnv('AI_DAILY_BUDGET_USD', '0')
  expect((await answer(request())).status).toBe(503)
  vi.stubEnv('AI_PROVIDER', 'mock')
  vi.stubEnv('AI_ALLOW_EXTERNAL_CALLS', 'false')
  expect((await answer(request('x'.repeat(4097)))).status).toBe(400)
  expect((await answer(request('x'.repeat(70000)))).status).toBe(400)
  const events = await (await answer(request('x'.repeat(4096)))).text()
  expect(events).toContain('模擬回覆')
  expect(events).toContain('RUN_FINISHED')
  vi.stubEnv('WEB_APP_ENV', 'production')
  expect((await answer(request())).status).toBe(503)
  expect(network).not.toHaveBeenCalled()
})
it('reserves whole attempts and rejects corrupt counters', () => {
  expect(nextReservation(94, 100, 5)).toBe(99)
  expect(nextReservation(95, 100, 5)).toBe(100)
  for (const used of [96, 100, -1, 0.5, NaN, undefined, '0'])
    expect(nextReservation(used, 100, 5)).toBeNull()
})
