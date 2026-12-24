import type { engagementId, workerId } from './operations-resource.value-objects'
import { contains } from './operations-effective-period.value-objects'
import type { Period } from './operations-effective-period.value-objects'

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
