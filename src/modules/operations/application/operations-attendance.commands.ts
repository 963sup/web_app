import { elapsed, instant } from '../domain/operations-effective-period.value-objects'
import type { AttendanceInput } from './operations-attendance.ports'
import { workLocation } from './operations-work-location.commands'
import { assignmentId, key } from '../domain/operations-resource.value-objects'
import { assess } from '../domain/operations-work-location.aggregates'
import type { OrganizationAccess } from '../../organization/application/organization-access.ports'
import type { RepositoryAccess } from '../../collaboration/application/collaboration-repository-access.ports'
import type { Schedule } from '../domain/operations-schedule.repositories'
import type { Visit } from '../domain/operations-attendance.aggregates'
import { step } from '../domain/operations-attendance.aggregates'

export async function attendance(
  store: Schedule,
  access: OrganizationAccess,
  resolve: RepositoryAccess,
  org: string,
  actor: string,
  input: AttendanceInput,
  now: number,
) {
  const { action = '', job = '', site = '', id = '', cursor = '' } = input
  if (typeof action !== 'string') throw Error('Action')
  if (
    cursor &&
    (typeof cursor !== 'string' ||
      !/^[-a-zA-Z0-9_:.]{1,400}$/.test(cursor) ||
      cursor === '.' ||
      cursor === '..')
  )
    throw Error('Cursor')
  if (['place', 'editPlace', 'disable', 'attach', 'detach', 'places'].includes(action)) {
    if ((await access.role(org, actor)) !== 'owner') throw Error('Owner')
    return workLocation(store, resolve, org, input)
  }
  const worker = (await store.link(actor))?.worker
  if (!worker) throw Error('Worker')
  const current = await store.duty(worker)
  const from = current?.state ?? 'off'
  if (action === 'status') return { state: from, destination: current?.visit?.destination ?? '' }
  if (action === 'history') {
    const rows = await store.changes(cursor, worker)
    return {
      rows: rows.map((r) => ({
        id: r.id,
        at: r.at,
        activity: r.before,
        duration: r.previousAt === null ? 0 : elapsed(instant(r.previousAt), instant(r.at)),
        action: r.action,
        destination: r.destination,
        origin: r.origin,
      })),
    }
  }
  async function eligible(ref: string) {
    const b = await store.booking(assignmentId(ref))
    if (
      !b ||
      b.worker !== worker ||
      b.kind !== 'worker' ||
      b.status !== 'scheduled' ||
      b.start > now ||
      b.end <= now
    )
      throw Error('Assignment')
    const term = await store.engagement(b.resource)
    if (
      !term ||
      term.worker !== worker ||
      term.endedAt !== null ||
      term.start > now ||
      term.end <= now ||
      (await resolve(org, b.destination)).repositoryId !== b.repositoryId
    )
      throw Error('Eligibility')
    return b
  }
  if (action === 'options') {
    const booking = await eligible(job)
    const links = await store.attachments(cursor, booking.repositoryId)
    const rows = await Promise.all(
      links.slice(0, 25).map(async (l) => {
        const p = await store.location(l.site)
        return l.enabled && p?.active ? { id: p.id, name: p.name } : null
      }),
    )
    return { rows: rows.filter(Boolean), next: links.length > 25 ? links[24].id : '' }
  }
  const receipt = actor + ':' + key(id)
  const locating = ['enter', 'leave', 'move', 'arrive'].includes(action)
  const intent = JSON.stringify([
    action,
    ...(action === 'enter' || action === 'move' ? [job, site] : []),
    ...(locating ? [input.lat, input.lng, input.accuracy, input.captured] : []),
  ])
  const signature = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(intent))),
  ).join('-')
  const old = await store.receipt(receipt)
  if (old) {
    if (old.intent !== signature) throw Error('Replay')
    return { state: old.state }
  }
  const state = step(from, action, current?.at ?? 0, now)
  const prior = current?.visit
  if (action === 'pause' || action === 'resume' || action === 'move') await eligible(prior!.job)
  let visit: Visit | null = state === 'off' ? null : (prior ?? null)
  if (action === 'enter' || action === 'move' || action === 'arrive') {
    const b = await eligible(action === 'arrive' ? prior!.job : job)
    const location = await store.location(key(action === 'arrive' ? prior!.site.id : site))
    if (
      !location?.active ||
      !(await store.attachment(b.repositoryId, location.id))?.enabled ||
      (action === 'move' && b.repositoryId === prior?.repositoryId)
    )
      throw Error('Destination')
    visit = { site: location, repositoryId: b.repositoryId, destination: b.destination, job: b.id }
  }
  const location =
    action === 'enter' || action === 'arrive'
      ? visit!.site
      : action === 'leave' || action === 'move'
        ? prior!.site
        : null
  const evidence = location ? assess(location, location.radius, input, now) : null
  const session =
    action === 'enter' || action === 'arrive' ? crypto.randomUUID() : (current?.session ?? '')
  const movement = action === 'move' ? crypto.randomUUID() : (current?.movement ?? '')
  const sequence = (current?.sequence ?? 0) + 1
  store.saveChange({
    id: worker + '_' + String(Number.MAX_SAFE_INTEGER - sequence).padStart(16, '0'),
    worker,
    at: now,
    action,
    previousAt: from === 'off' ? null : current!.at,
    sourceJob: prior?.job ?? '',
    targetJob: visit?.job ?? '',
    sourceRepository: prior?.repositoryId ?? '',
    targetRepository: visit?.repositoryId ?? '',
    before: from,
    state,
    origin: prior?.destination ?? '',
    destination: visit?.destination ?? '',
    session,
    movement,
    location,
    evidence,
  })
  store.saveDuty({
    id: worker,
    state,
    at: now,
    sequence,
    visit,
    session: state === 'working' || state === 'resting' ? session : '',
    movement: state === 'moving' ? movement : '',
  })
  store.saveReceipt({ id: receipt, intent: signature, state })
  return { state }
}
