import type { OrganizationAccess } from '../../organization/contracts/access.query.contract'
import type { RepositoryAccess } from '../../collaboration/contracts/repository-access.query.contract'
import type { Booking } from '../domain/booking.aggregate'
import { closeBooking } from '../domain/booking.aggregate'
import type { Schedule } from '../domain/schedule.repository'
import { assetCode, transition } from '../domain/asset.aggregate'
import { assignable } from '../domain/worker.aggregate'
import { overlaps, period } from '../domain/effective-period.vo'
import { browse } from './schedule.query'

export type ScheduleInput = {
  action?: string
  id?: string
  target?: string
  name?: string
  start?: number
  end?: number
  destination?: string
  cursor?: string
  kind?: string
  ownerId?: string
}
function uuid(id: string) {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
    throw Error('Invalid identifier')
  return id
}
function label(value?: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) throw Error('Invalid name')
  return value.trim()
}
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
  if (action === 'asset') {
    const code = assetCode(id)
    if (await store.read('assets', code)) throw Error('Duplicate code')
    store.save('assets', { id: code, name: label(input.name), status: 'active', revision: 0 })
    return { id: code }
  }
  if (action === 'worker' || action === 'link') {
    const worker =
      action === 'worker'
        ? { id: crypto.randomUUID(), name: label(input.name), account: '' }
        : await store.read('workers', uuid(id))
    if (!worker || worker.account || (action === 'link' && !target)) throw Error('Denied')
    if (target) {
      if (!(await eligible(uuid(target))) || (await store.read('links', target)))
        throw Error('Unavailable')
      store.save('links', { id: target, worker: worker.id })
      worker.account = target
    }
    store.save('workers', worker)
    return { id: worker.id }
  }
  if (action === 'engage') {
    if (!(await store.read('workers', uuid(target)))) throw Error('Unknown worker')
    const term = {
      id: crypto.randomUUID(),
      worker: target,
      ...period(input.start!, input.end!),
      endedAt: null,
      revision: 0,
    }
    if (term.end <= now) throw Error('Expired')
    store.save('terms', term)
    return { id: term.id }
  }
  if (action === 'terminate') {
    const term = await store.read('terms', uuid(id))
    if (!term || term.endedAt !== null || (await store.calendar('worker:' + id, now)).length)
      throw Error('Unavailable')
    store.save('terms', { ...term, endedAt: now })
    return { id }
  }
  if (action === 'maintain' || action === 'retire' || action === 'restore') {
    const asset = await store.read('assets', assetCode(id))
    if (!asset) throw Error('Unknown asset')
    const busy = (await store.calendar('asset:' + asset.id, now)).length > 0
    store.save('assets', { ...asset, status: transition(asset.status, action, busy) })
    return { id: asset.id }
  }
  if (action === 'cancel' || action === 'release' || action === 'complete') {
    const row = await store.read('bookings', uuid(id))
    if (!row) throw Error('Missing')
    const status = closeBooking(row, action, now)
    if (row.status === status) return { id }
    store.save('bookings', { ...row, status, closedAt: now })
    return { id }
  }
  if (action !== 'allocate' && action !== 'assign') throw Error('Invalid action')
  const kind = action === 'allocate' ? 'asset' : 'worker'
  const resource = kind === 'asset' ? assetCode(target) : uuid(target)
  const when = period(input.start!, input.end!)
  const { repositoryId, permission } = await resolve(org, destination)
  if (permission === 'read') throw Error('Denied')
  const previous = await store.read('bookings', uuid(id))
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
  const booking: Booking = {
    id,
    kind,
    worker: '',
    resource,
    repositoryId,
    destination: destination.toLowerCase(),
    actor,
    ...when,
    status: 'scheduled',
    closedAt: null,
  }
  if (kind === 'asset') {
    const asset = await store.read('assets', resource)
    if (
      asset?.status !== 'active' ||
      (await store.calendar('asset:' + resource, when.start)).some((row) => overlaps(row, when))
    )
      throw Error('Unavailable')
    store.save('assets', { ...asset, revision: asset.revision + 1 })
  } else {
    const term = await store.read('terms', resource)
    if (!term || !assignable(term, when)) throw Error('Invalid assignment')
    booking.worker = term.worker
    store.save('terms', { ...term, revision: term.revision + 1 })
  }
  store.save('bookings', booking)
  return { id }
}
