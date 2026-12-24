import type { RepositoryId } from '../../../shared/kernel/repository-id'
import type {
  allocationId,
  assignmentId,
  engagementId,
  workerId,
} from './operations-resource.value-objects'
import type { Period } from './operations-effective-period.value-objects'

type Reservation = Period & {
  repositoryId: RepositoryId
  destination: string
  actor: string
  status: 'scheduled' | 'released' | 'cancelled' | 'completed'
  closedAt: number | null
}
export type AssetAllocation = Reservation & {
  id: ReturnType<typeof allocationId>
  resource: string
  kind: 'asset'
  worker: ''
}
export type WorkAssignment = Reservation & {
  id: ReturnType<typeof assignmentId>
  resource: ReturnType<typeof engagementId>
  kind: 'worker'
  worker: ReturnType<typeof workerId>
}
export type Booking = AssetAllocation | WorkAssignment
type Slot = Pick<Booking, 'start' | 'end' | 'kind' | 'status'>
export function displayStatus(row: Slot, now: number) {
  return row.status === 'scheduled' && now >= row.end ? 'expired' : row.status
}
export function closeBooking(row: Slot, action: 'cancel' | 'release' | 'complete', now: number) {
  const status = action === 'cancel' ? 'cancelled' : action === 'release' ? 'released' : 'completed'
  if (row.status === status) return status
  if (
    row.status !== 'scheduled' ||
    (action === 'cancel'
      ? now >= row.start
      : now < row.start ||
        now >= row.end ||
        row.kind !== (action === 'release' ? 'asset' : 'worker'))
  )
    throw Error('Invalid state')
  return status
}
