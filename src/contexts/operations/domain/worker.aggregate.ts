import type { engagementId, workerId } from './resource.vo'
import { contains } from './effective-period.vo'
import type { Period } from './effective-period.vo'

export type Worker = { id: ReturnType<typeof workerId>; name: string; account: string }
export type Engagement = Period & {
  id: ReturnType<typeof engagementId>
  worker: ReturnType<typeof workerId>
  endedAt: number | null
  revision: number
}
export function assignable(term: Engagement, when: Period) {
  return term.endedAt === null && contains(term, when)
}
