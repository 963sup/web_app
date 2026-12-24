import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import { assetCode } from '../domain/operations-asset.aggregates'
import {
  allocationId,
  assignmentId,
  engagementId,
  key,
  workerId,
} from '../domain/operations-resource.value-objects'
import { fence, point } from '../domain/operations-work-location.aggregates'
import { named, repoRef, revisionNumber, windowOf } from './operations-resources-mapper.outbound'
import type { Booking } from '../domain/operations-booking.aggregates'
import type { Duty, State } from '../domain/operations-attendance.aggregates'

type Row = Record<string, unknown>
export function restoreWorker(id: string, r: Row) {
  invariant(typeof r.account === 'string')
  return {
    id: workerId(id),
    name: named(id, r),
    account: r.account === '' ? '' : uuidV4(r.account),
  }
}
export function engagement(id: string, r: Row) {
  invariant(
    id === r.id &&
      typeof r.worker === 'string' &&
      (r.endedAt === null || typeof r.endedAt === 'number'),
  )
  return {
    id: engagementId(id),
    worker: workerId(r.worker),
    ...windowOf(r),
    revision: revisionNumber(r.revision),
    endedAt: r.endedAt === null ? null : timestamp(r.endedAt),
  }
}
export function asset(id: string, r: Row) {
  const status = r.status
  invariant(
    assetCode(id) === id &&
      (status === 'active' || status === 'maintenance' || status === 'retired'),
  )
  return { id, name: named(id, r), status, revision: revisionNumber(r.revision) } as const
}
export function booking(id: string, r: Row): Booking {
  const { kind, status, resource, worker, actor, destination, closedAt } = r
  invariant(
    id === r.id &&
      typeof resource === 'string' &&
      typeof actor === 'string' &&
      typeof destination === 'string' &&
      destination.length > 0,
  )
  invariant(
    status === 'scheduled' ||
      status === 'cancelled' ||
      (kind === 'worker' && status === 'completed') ||
      (kind === 'asset' && status === 'released'),
  )
  invariant(status === 'scheduled' ? closedAt === null : typeof closedAt === 'number')
  const slot = {
    ...windowOf(r),
    actor: uuidV4(actor),
    destination,
    repositoryId: repoRef(r.repositoryId),
    status,
    closedAt: typeof closedAt === 'number' ? timestamp(closedAt) : null,
  } as const
  if (kind === 'worker') {
    invariant(typeof worker === 'string')
    return {
      ...slot,
      id: assignmentId(id),
      kind,
      resource: engagementId(resource),
      worker: workerId(worker),
    }
  }
  invariant(kind === 'asset' && worker === '' && assetCode(resource) === resource)
  return { ...slot, id: allocationId(id), kind, worker, resource }
}
export function site(id: string, r: Row) {
  invariant(
    typeof r.lat === 'number' &&
      typeof r.lng === 'number' &&
      typeof r.radius === 'number' &&
      typeof r.active === 'boolean',
  )
  return {
    id: key(id),
    name: named(id, r),
    active: r.active,
    ...point(r.lat, r.lng),
    radius: fence(r.radius),
    version: revisionNumber(r.version, 1),
  }
}
export function attachment(id: string, r: Row) {
  const repositoryId = repoRef(r.repositoryId)
  invariant(
    id === r.id &&
      typeof r.site === 'string' &&
      typeof r.enabled === 'boolean' &&
      id === repositoryId + ':' + key(r.site),
  )
  return { id, repositoryId, site: r.site, enabled: r.enabled }
}
export function link(id: string, r: Row) {
  invariant(uuidV4(id) === r.id && typeof r.worker === 'string')
  return { worker: workerId(r.worker) }
}
function state(s: unknown): State {
  invariant(s === 'off' || s === 'working' || s === 'resting' || s === 'moving')
  return s
}
export function receipt(id: string, r: Row) {
  invariant(r.id === id && typeof r.intent === 'string')
  return { intent: r.intent, state: state(r.state) }
}
function object(value: unknown): asserts value is Row {
  invariant(value && typeof value === 'object' && !Array.isArray(value))
}
export function duty(id: string, r: Row): Duty {
  const { session, movement, visit } = r
  const status = state(r.state)
  invariant(
    id === r.id &&
      typeof r.at === 'number' &&
      typeof session === 'string' &&
      typeof movement === 'string',
  )
  invariant(status === 'moving' ? !!uuidV4(movement) : movement === '')
  invariant(status === 'resting' || status === 'working' ? !!uuidV4(session) : session === '')
  const base = {
    id: workerId(id),
    at: timestamp(r.at),
    sequence: revisionNumber(r.sequence, 1),
    session,
    movement,
    state: status,
  }
  if (status === 'off') {
    invariant(visit === null)
    return { ...base, visit: null }
  }
  object(visit)
  object(visit.site)
  invariant(
    typeof visit.site.id === 'string' &&
      typeof visit.job === 'string' &&
      typeof visit.destination === 'string',
  )
  return {
    ...base,
    visit: {
      site: site(visit.site.id, visit.site),
      job: assignmentId(visit.job),
      repositoryId: repoRef(visit.repositoryId),
      destination: visit.destination,
    },
  }
}
export function change(id: string, r: Row) {
  const { worker, at, previousAt, action, destination, origin } = r
  invariant(
    id === r.id &&
      typeof worker === 'string' &&
      id.startsWith(workerId(worker) + '_') &&
      typeof at === 'number' &&
      (previousAt === null || (typeof previousAt === 'number' && previousAt <= at)) &&
      typeof action === 'string' &&
      typeof destination === 'string' &&
      typeof origin === 'string',
  )
  return {
    id,
    worker,
    at: timestamp(at),
    previousAt: previousAt === null ? null : timestamp(previousAt),
    before: state(r.before),
    action,
    destination,
    origin,
  }
}
