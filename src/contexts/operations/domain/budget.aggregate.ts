import type { budgetId } from './resource.vo'
import type { Money } from './money.vo'
import type { Period } from './effective-period.vo'
import { money } from './money.vo'

export type Budget = Period &
  Money & {
    id: ReturnType<typeof budgetId>
    name: string
    available: number
    closed: boolean
  }
export type Funding = {
  id: string
  budget: string
  currency: string
  repositoryId: string
  amount: number
  releasedAt: number | null
  actor: string
  at: number
}
export function reserve(
  b: Pick<Budget, 'available' | 'closed' | 'start' | 'end'> & { currency: string },
  amount: number,
  currency: string,
  now: number,
) {
  const value = money(amount, currency)
  if (
    b.closed ||
    b.start > now ||
    now >= b.end ||
    value.currency !== b.currency ||
    amount > b.available
  )
    throw Error('Unavailable budget')
  return b.available - amount
}
export function release(b: Budget, f: Funding) {
  if (
    f.currency !== b.currency ||
    f.budget !== b.id ||
    f.releasedAt !== null ||
    b.available + f.amount > b.amount
  )
    throw Error('Invalid release')
  return b.available + f.amount
}
