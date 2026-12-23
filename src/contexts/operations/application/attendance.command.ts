import type { OrganizationAccess } from '../../organization/contracts/access.query.contract'
import type { RepositoryAccess } from '../../collaboration/contracts/repository-access.query.contract'
import type { Schedule } from '../domain/schedule.repository'
import type { Visit } from '../domain/attendance.aggregate'
import { assess, fence, point, step } from '../domain/attendance.aggregate'

export type AttendanceInput = {
  action?: string
  id?: string
  job?: string
  site?: string
  name?: string
  destination?: string
  lat?: number
  lng?: number
  radius?: number
  accuracy?: number
  captured?: number
  cursor?: string
}
function key(value: string) {
  if (typeof value !== 'string' || !/^[-a-zA-Z0-9_]{1,100}$/.test(value)) throw Error('Identifier')
  return value
}
export async function attendance(
  store: Schedule,
  access: OrganizationAccess,
  resolve: RepositoryAccess,
  org: string,
  actor: string,
  input: AttendanceInput,
  now: number,
) {
  const { action = '', job = '', site = '', id = '', destination = '', cursor = '' } = input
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
    if (action === 'places') return { rows: await store.page('places', cursor) }
    if (action === 'place' || action === 'editPlace') {
      const old = await store.read('places', key(id))
      if (
        (action === 'place' ? !!old : !old?.active) ||
        typeof input.name !== 'string' ||
        !input.name.trim() ||
        input.name.length > 100
      )
        throw Error('Place')
      store.save('places', {
        id,
        name: input.name.trim(),
        active: true,
        ...point(input.lat!, input.lng!),
        radius: fence(input.radius!),
        version: (old?.version ?? 0) + 1,
      })
      return { id }
    }
    const location = await store.read('places', key(site))
    if (!location) throw Error('Missing')
    if (action === 'disable')
      store.save('places', { ...location, active: false, version: location.version + 1 })
    else {
      const { repositoryId, permission } = await resolve(org, destination)
      if (permission === 'read' || (!location.active && action === 'attach')) throw Error('Denied')
      store.save('sites', {
        id: repositoryId + ':' + site,
        repositoryId,
        site,
        enabled: action === 'attach',
      })
    }
    return { id: site }
  }
  const worker = (await store.read('links', actor))?.worker
  if (!worker) throw Error('Worker')
  const current = await store.read('duty', worker)
  const from = current?.state ?? 'off'
  if (action === 'status') return { state: from, destination: current?.visit?.destination ?? '' }
  if (action === 'history') {
    const rows = await store.page('changes', cursor, ['worker', worker])
    return {
      rows: rows.map((r) => ({
        id: r.id,
        at: r.at,
        activity: r.before,
        duration: r.previousAt === null ? 0 : r.at - r.previousAt,
        action: r.action,
        destination: r.destination,
        origin: r.origin,
      })),
    }
  }
  async function eligible(ref: string) {
    const b = await store.read('bookings', key(ref))
    if (
      !b ||
      b.worker !== worker ||
      b.kind !== 'worker' ||
      b.status !== 'scheduled' ||
      b.start > now ||
      b.end <= now
    )
      throw Error('Assignment')
    const term = await store.read('terms', b.resource)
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
    const links = await store.page('sites', cursor, ['repositoryId', booking.repositoryId])
    const rows = await Promise.all(
      links.slice(0, 25).map(async (l) => {
        const p = await store.read('places', l.site)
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
  const old = await store.read('receipts', receipt)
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
    const location = await store.read('places', key(action === 'arrive' ? prior!.site.id : site))
    if (
      !location?.active ||
      !(await store.read('sites', b.repositoryId + ':' + location.id))?.enabled ||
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
  store.save('changes', {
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
  store.save('duty', {
    id: worker,
    state,
    at: now,
    sequence,
    visit,
    session: state === 'working' || state === 'resting' ? session : '',
    movement: state === 'moving' ? movement : '',
  })
  store.save('receipts', { id: receipt, intent: signature, state })
  return { state }
}
