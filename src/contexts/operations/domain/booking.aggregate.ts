import type { Period } from './effective-period.vo'

export type Booking = Period & {
  id: string
  worker: string
  resource: string
  kind: 'asset' | 'worker'
  repositoryId: string
  destination: string
  actor: string
  status: 'scheduled' | 'released' | 'cancelled' | 'completed'
  closedAt: number | null
}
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
