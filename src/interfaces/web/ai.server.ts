import { respond } from '../../infrastructure/ai/chat.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'

// Reserve five US cents per attempt. Never refund a timeout or interrupted stream.
// This bounds calls, not the provider invoice. No positive default budget.
const reserveCents = 5
function cents(raw: string | undefined) {
  if (!raw || !/^\d{1,2}(?:\.\d{1,2})?$/.test(raw)) return 0
  return Math.round(Number(raw) * 100)
}
export function nextReservation(used: unknown, limit: number) {
  if (
    typeof used !== 'number' ||
    !Number.isSafeInteger(used) ||
    used < 0 ||
    !Number.isSafeInteger(limit) ||
    used + reserveCents > limit
  )
    return null
  return used + reserveCents
}
function reserve(day: number, month: number) {
  return firebaseTransaction(async (db, tx) => {
    const date = new Date().toISOString().slice(0, 10)
    const ledger = db.collection('aiReservations')
    const daily = ledger.doc(date),
      monthly = ledger.doc(date.slice(0, 7))
    const snapshots = await tx.getAll(daily, monthly)
    const [d, m] = snapshots.map((snapshot, index) =>
      nextReservation(snapshot.exists ? snapshot.get('cents') : 0, index === 0 ? day : month),
    )
    if (d == null || m == null) return false
    tx.set(daily, { cents: d })
    tx.set(monthly, { cents: m })
    return true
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
  const day = cents(env.AI_DAILY_BUDGET_USD),
    month = cents(env.AI_MONTHLY_BUDGET_USD)
  const key = env.WEB_APP_OPENAI_API_KEY?.trim(),
    maxTokens = Number(env.AI_MAX_OUTPUT_TOKENS)
  if (
    env.AI_PROVIDER !== 'openai' ||
    env.AI_ALLOW_EXTERNAL_CALLS !== 'true' ||
    !key ||
    !Number.isInteger(maxTokens) ||
    maxTokens < 16 ||
    maxTokens > 512 ||
    day < reserveCents ||
    day > 250 ||
    month < day ||
    month > 8000
  )
    return new Response(null, { status: 503 })
  if (!(await reserve(day, month))) return new Response(null, { status: 429 })
  return respond({ provider: 'openai', key, maxTokens }, prompt)
}
