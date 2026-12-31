import { respond } from '../../infrastructure/ai/chat.server'
import { reserveUsage } from '../../infrastructure/firebase/ai-usage.server'

import type { Meter } from '../../infrastructure/ai/chat.server'

const profiles = {
  inbox: ['low', 512],
  issues: ['low', 1024],
  tasks: ['medium', 2048],
  risk: ['medium', 2048],
  search: ['low', 1024],
  approval: ['medium', 2048],
  general: ['low', 1024],
} as const
// Standard short-context USD per million, expressed in tenths of a microdollar per token.
function charge(u: Meter) {
  return (u.input - u.cached - u.written) * 80 + u.cached * 4 + u.written * 100 + u.output * 400
}
const minimumCents = 1
function cents(raw: string | undefined) {
  if (!raw || !/^\d{1,2}(?:\.\d{1,2})?$/.test(raw)) return 0
  return Math.round(Number(raw) * 100)
}
async function readPrompt(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return null
  const bytes = new Uint8Array(65536)
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > bytes.length) {
      await reader.cancel()
      return null
    }
    bytes.set(value, size)
    size += value.length
  }
  const body = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)))
  const last = Array.isArray(body?.messages) ? body.messages.at(-1) : null
  if (last?.role !== 'user') return null
  const raw =
    last.parts?.length === 1 && last.parts[0]?.type === 'text'
      ? last.parts[0].content
      : last.content
  return typeof raw === 'string' && raw.trim() && new TextEncoder().encode(raw).length <= 4096
    ? raw.trim()
    : null
}
export async function answer(request: Request) {
  const prompt = await readPrompt(request).catch(() => null)
  if (!prompt) return new Response(null, { status: 400 })
  const env = process.env
  if (
    env.AI_PROVIDER === 'mock' &&
    env.WEB_APP_ENV === 'local' &&
    env.AI_ALLOW_EXTERNAL_CALLS === 'false'
  )
    return respond({ provider: 'mock' }, prompt)
  const localBox = env.WEB_APP_ENV === 'local' && env.AI_USE_BOX_KEY === 'true'
  const day =
      env.WEB_APP_ENV === 'local' && env.AI_DAILY_BUDGET_USD === 'off'
        ? null
        : cents(env.AI_DAILY_BUDGET_USD),
    month = cents(env.AI_MONTHLY_BUDGET_USD)
  const key = (localBox ? env.OPENAI_API_KEY : env.WEB_APP_OPENAI_API_KEY)?.trim(),
    ceiling = Number(env.AI_MAX_OUTPUT_TOKENS)
  if (
    env.AI_PROVIDER !== 'openai' ||
    env.AI_ALLOW_EXTERNAL_CALLS !== 'true' ||
    !key ||
    !Number.isInteger(ceiling) ||
    ceiling < 16 ||
    ceiling > 2048 ||
    month < minimumCents ||
    (day !== null && (day < minimumCents || day > 250 || month < day)) ||
    month > 8000
  )
    return new Response(null, { status: 503 })
  const task = request.headers.get('x-ai-task') ?? 'general'
  if (!Object.hasOwn(profiles, task)) return new Response(null, { status: 400 })
  const model = env.AI_MODEL ?? 'gpt-6.3-astra'
  const [defaultEffort, defaultCap] = profiles[task as keyof typeof profiles]
  const prefix = 'AI_' + task.toUpperCase()
  const effort = env[prefix + '_REASONING_EFFORT'] ?? defaultEffort
  const rawCap = env[prefix + '_MAX_OUTPUT_TOKENS'] ?? String(defaultCap)
  const cap = Number(rawCap)
  // Only allow models covered by the reservation and settlement tariff.
  if (
    model !== 'gpt-6.3-astra' ||
    (effort !== 'low' && effort !== 'medium') ||
    !/^[1-9][0-9]{1,3}$/.test(rawCap) ||
    cap < 16 ||
    cap > 2048
  )
    return new Response(null, { status: 503 })
  const maxTokens = Math.min(ceiling, cap)
  const hold = (new TextEncoder().encode(prompt).length + 512) * 100 + maxTokens * 400
  const commitUsage = await reserveUsage(day, month, task, effort, maxTokens, hold)
  if (!commitUsage) return new Response(null, { status: 429 })
  const settle = (usage: Meter) => commitUsage(usage, charge(usage))
  return respond({ provider: 'openai', model, key, maxTokens, effort, settle }, prompt)
}
