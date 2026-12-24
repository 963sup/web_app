import type { ScheduleInput } from './operations-schedule.ports'
import { assignWorker, workforce } from './operations-workforce.commands'
import { allocateAsset, physical } from './operations-physical.commands'
import {
  allocationId,
  assignmentId,
  bookingId,
  engagementId,
  uuid,
} from '../domain/operations-resource.value-objects'
import type { OrganizationAccess } from '../../organization/application/organization-access.ports'
import type { RepositoryAccess } from '../../collaboration/application/collaboration-repository-access.ports'
import { closeBooking } from '../domain/operations-booking.aggregates'
import type { Schedule } from '../domain/operations-schedule.repositories'
import { assetCode } from '../domain/operations-asset.aggregates'
import { period } from '../domain/operations-effective-period.value-objects'
import { browse } from './operations-schedule.queries'

export async function schedule(
  store: Schedule,
  access: OrganizationAccess,
  resolve: RepositoryAccess,
  eligible: (id: string) => Promise<boolean>,
  org: string,
  actor: string,
  input: ScheduleInput,
  now: number,
) {
  const { action = '', target = '', id = '', destination = '', cursor = '' } = input
  if (
    (input.kind !== undefined && input.kind !== 'organization') ||
    (input.ownerId !== undefined && input.ownerId !== org)
  )
    throw Error('Invalid destination scope')
  const owner = (await access.role(org, actor)) === 'owner'
  if (['assets', 'workers', 'terms', 'bookings', 'summary', 'mine'].includes(action))
    return browse(store, resolve, org, actor, owner, action, cursor, destination, now)
  if (!owner) throw Error('Denied')
  if (['asset', 'maintain', 'retire', 'restore'].includes(action))
    return physical(store, input, now)
  if (['worker', 'link', 'engage', 'terminate'].includes(action))
    return workforce(store, input, eligible, now)
  if (action === 'cancel' || action === 'release' || action === 'complete') {
    const row = await store.booking(
      action === 'cancel'
        ? bookingId(id)
        : action === 'release'
          ? allocationId(id)
          : assignmentId(id),
    )
    if (!row) throw Error('Missing')
    const status = closeBooking(row, action, now)
    if (row.status === status) return { id }
    store.saveBooking({ ...row, status, closedAt: now })
    return { id }
  }
  if (action !== 'allocate' && action !== 'assign') throw Error('Invalid action')
  const kind = action === 'allocate' ? 'asset' : 'worker'
  const resource = kind === 'asset' ? assetCode(target) : uuid(target)
  const when = period(input.start!, input.end!)
  const { repositoryId, permission } = await resolve(org, destination)
  if (permission === 'read') throw Error('Denied')
  const previous = await store.booking(action === 'allocate' ? allocationId(id) : assignmentId(id))
  if (previous) {
    if (
      previous.actor !== actor ||
      previous.repositoryId !== repositoryId ||
      previous.resource !== resource ||
      previous.kind !== kind ||
      previous.start !== when.start ||
      previous.end !== when.end
    )
      throw Error('Conflicting replay')
    return { id }
  }
  if (when.end <= now) throw Error('Expired')
  const slot = {
    id,
    resource,
    repositoryId,
    destination: destination.toLowerCase(),
    actor,
    ...when,
    status: 'scheduled' as const,
    closedAt: null,
  }
  if (kind === 'asset')
    await allocateAsset(store, { ...slot, id: allocationId(id), kind, worker: '' })
  else
    await assignWorker(store, {
      ...slot,
      id: assignmentId(id),
      resource: engagementId(resource),
      kind,
    })
  return { id }
}
