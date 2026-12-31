import { firebaseTransaction } from './runtime.server'

const unitsPerCent = 100000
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
export async function reserveUsage(
  day: number | null,
  month: number,
  task: string,
  effort: string,
  maxTokens: number,
  hold: number,
) {
  const id = crypto.randomUUID()
  const date = new Date().toISOString().slice(0, 10)
  const periods = day === null ? [date.slice(0, 7)] : [date.slice(0, 7), date]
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
  return (
    usage: {
      input: number
      cached: number
      written: number
      output: number
      reasoning: number
      status: 'completed' | 'incomplete'
    },
    cost: number,
  ) =>
    firebaseTransaction(async (db, tx) => {
      const ref = db.collection('aiUsage').doc(id)
      const entry = await tx.get(ref)
      const status = entry.get('status')
      if (status === 'completed' || status === 'incomplete') return
      if (
        status !== 'pending' ||
        entry.get('hold') !== hold ||
        !Number.isSafeInteger(cost) ||
        cost < 0
      )
        throw Error('Invalid ledger')
      const rows = await tx.getAll(
        ...periods.map((period) => db.collection('aiReservations').doc(period)),
      )
      for (const row of rows) {
        const total = row.get('units')
        if (!Number.isSafeInteger(total) || total < hold) throw Error('Invalid ledger')
        const units = total - hold + cost
        if (!Number.isSafeInteger(units)) throw Error('Invalid ledger')
        tx.update(row.ref, { units })
      }
      tx.update(ref, { ...usage, cost, settledAt: Date.now() })
    })
}
