import type { Schedule } from '../domain/operations-schedule.repositories'
import type { AttendanceInput } from '../ports/operations-attendance.ports'
import type { RepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import { key } from '../domain/operations-resource.value-objects'
import { fence, point } from '../domain/operations-work-location.aggregates'

export async function workLocation(
  store: Pick<Schedule, 'location' | 'saveLocation' | 'saveAttachment' | 'locations'>,
  resolve: RepositoryAccess,
  org: string,
  input: AttendanceInput,
) {
  const { action, id = '', site = '', cursor = '', destination = '' } = input
  if (action === 'places') return { rows: await store.locations(cursor) }
  if (action === 'place' || action === 'editPlace') {
    const old = await store.location(key(id))
    if (
      (action === 'place' ? !!old : !old?.active) ||
      typeof input.name !== 'string' ||
      !input.name.trim() ||
      input.name.length > 100
    )
      throw Error('Place')
    store.saveLocation({
      id,
      name: input.name.trim(),
      active: true,
      ...point(input.lat!, input.lng!),
      radius: fence(input.radius!),
      version: (old?.version ?? 0) + 1,
    })
    return { id }
  }
  const location = await store.location(key(site))
  if (!location) throw Error('Missing')
  if (action === 'disable')
    store.saveLocation({ ...location, active: false, version: location.version + 1 })
  else {
    const { repositoryId, permission } = await resolve(org, destination)
    if (permission === 'read' || (!location.active && action === 'attach')) throw Error('Denied')
    store.saveAttachment({
      repositoryId,
      site,
      enabled: action === 'attach',
    })
  }
  return { id: site }
}
