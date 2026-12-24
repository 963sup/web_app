import { displayStatus } from '../domain/operations-booking.aggregates'
import type { Booking } from '../domain/operations-booking.aggregates'
import type { Schedule } from '../domain/operations-schedule.repositories'
import type { RepositoryAccess } from '../../collaboration/application/collaboration-repository-access.ports'

function page<T extends { id: string }>(rows: Array<T>) {
  return { rows: rows.slice(0, 25), next: rows.length > 25 ? rows[24].id : '' }
}
export async function browse(
  store: Schedule,
  resolve: RepositoryAccess,
  org: string,
  actor: string,
  owner: boolean,
  action: string,
  cursor: string,
  repoName: string,
  now: number,
) {
  const history = (row: Booking) => ({ ...row, status: displayStatus(row, now) })
  if (cursor && !/^[a-z0-9_-]{1,48}$/i.test(cursor)) throw Error('Invalid cursor')
  if (action === 'summary') {
    const { repositoryId } = await resolve(org, repoName)
    const rows = await store.history(cursor, repositoryId)
    return page(
      rows.map(history).map(({ id, kind, start, end, status, closedAt }) => ({
        id,
        kind,
        start,
        end,
        status,
        closedAt,
      })),
    )
  }
  if (action === 'mine') {
    const link = await store.link(actor)
    if (!link) return { rows: [], next: '' }
    const rows = await store.assignments(cursor, link.worker)
    return page(
      rows.map(history).map(({ id, start, end, status, closedAt, destination }) => ({
        id,
        start,
        end,
        status,
        closedAt,
        destination,
      })),
    )
  }
  if (!owner) throw Error('Denied')
  if (action === 'bookings') return page((await store.history(cursor)).map(history))
  if (action === 'assets' || action === 'workers' || action === 'terms')
    return action === 'assets'
      ? page(await store.listAssets(cursor))
      : action === 'terms'
        ? page(await store.listTerms(cursor))
        : page(await store.listWorkers(cursor))
  throw Error('Unknown query')
}
