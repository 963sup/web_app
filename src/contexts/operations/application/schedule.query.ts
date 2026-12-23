import { displayStatus } from '../domain/booking.aggregate'
import type { Booking } from '../domain/booking.aggregate'
import type { Schedule } from '../domain/schedule.repository'
import type { RepositoryAccess } from '../../collaboration/contracts/repository-access.query.contract'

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
    const rows = await store.page('bookings', cursor, ['repositoryId', repositoryId])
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
    const link = await store.read('links', actor)
    if (!link) return { rows: [], next: '' }
    const rows = await store.page('bookings', cursor, ['worker', link.worker])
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
  if (action === 'bookings') return page((await store.page('bookings', cursor)).map(history))
  if (action === 'assets' || action === 'workers' || action === 'terms')
    return page(await store.page(action, cursor))
  throw Error('Unknown query')
}
