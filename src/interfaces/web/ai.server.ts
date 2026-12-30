import { respond } from '../../infrastructure/ai/chat.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'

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
const unitsPerCent = 100000
function charge(u: Meter) {
  return (u.input - u.cached - u.written) * 80 + u.cached * 4 + u.written * 100 + u.output * 400
}
const minimumCents = 1
function cents(raw: string | undefined) {
  if (!raw || !/^\d{1,2}(?:\.\d{1,2})?$/.test(raw)) return 0
  return Math.round(Number(raw) * 100)
}
export function nextReservation(used: unknown, limit: number, amount: number) {
  if (
    typeof used !== 'number' ||
    !Number.isSafeInteger(used) ||
    used < 0 ||
    !Number.isSafeInteger(limit) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    used + amount > limit
  )
    return null
  return used + amount
}
async function reserve(
  day: number | null,
  month: number,
  task: string,
  effort: string,
  maxTokens: number,
  bytes: number,
) {
  const id = crypto.randomUUID()
  const date = new Date().toISOString().slice(0, 10)
  const periods = day === null ? [date.slice(0, 7)] : [date.slice(0, 7), date]
  // One bounded prompt, instruction and framing allowance, plus maximum output.
  const hold = (bytes + 512) * 100 + maxTokens * 400
  const accepted = await firebaseTransaction(async (db, tx) => {
    const refs = periods.map((period) => db.collection('aiReservations').doc(period))
    const rows = await tx.getAll(...refs)
    const totals = rows.map((row, i) =>
      nextReservation(
        row.exists ? (row.get('units') ?? row.get('cents') * unitsPerCent) : 0,
        (i === 0 ? month : (day ?? 0)) * unitsPerCent,
        hold,
      ),
    )
    if (totals.includes(null)) return false
    refs.forEach((ref, i) => tx.set(ref, { units: totals[i] }))
    tx.create(db.collection('aiUsage').doc(id), {
      task,
      effort,
      maxTokens,
      date,
      hold,
      status: 'pending',
      createdAt: Date.now(),
    })
    return true
  })
  if (!accepted) return null
  return (usage: Meter) =>
    firebaseTransaction(async (db, tx) => {
      const ref = db.collection('aiUsage').doc(id)
      const entry = await tx.get(ref)
      if (entry.get('status') !== 'pending') return
      const cost = charge(usage)
      const rows = await tx.getAll(
        ...periods.map((period) => db.collection('aiReservations').doc(period)),
      )
      for (const row of rows) {
        const total = row.get('units')
        if (!Number.isSafeInteger(total) || total < hold) throw Error('Invalid ledger')
        tx.update(row.ref, { units: total - hold + cost })
      }
      tx.update(ref, { ...usage, cost, settledAt: Date.now() })
    })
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
  const settle = await reserve(
    day,
    month,
    task,
    effort,
    maxTokens,
    new TextEncoder().encode(prompt).length,
  )
  if (!settle) return new Response(null, { status: 429 })
  return respond({ provider: 'openai', model, key, maxTokens, effort, settle }, prompt)
}
