import { contains } from '../effective-period.vo'
import type { Period } from '../effective-period.vo'

export type Worker = { id: string; name: string; account: string }
export type Engagement = Period & {
  id: string
  worker: string
  endedAt: number | null
  revision: number
}
export function assignable(term: Engagement, when: Period) {
  return term.endedAt === null && contains(term, when)
}
