import type { Resources } from '../ports/operations-resources.ports'

export async function resourcePage(
  store: Resources,
  action: string,
  cursor: string,
  scope: string,
) {
  function page<T extends { id: string }>(rows: Array<T>) {
    return { rows: rows.slice(0, 25), next: rows.length > 25 ? rows[24].id : '' }
  }
  if (action === 'documents')
    return page(
      (await store.documents(scope, cursor)).map(({ id, name, version, archived }) => ({
        id,
        name,
        version,
        archived,
      })),
    )
  if (action === 'budgets') return page(await store.budgets(cursor))
  if (action === 'funds')
    return page(
      (await store.funds(scope, cursor)).map(
        ({ id, amount, currency, repositoryId, releasedAt }) => ({
          id,
          amount,
          currency,
          repositoryId,
          releasedAt,
        }),
      ),
    )
  if (action === 'licenses')
    return page(
      (await store.licenses(cursor)).map(({ id, name, seats, start, end, terminated }) => ({
        id,
        name,
        seats,
        start,
        end,
        terminated,
      })),
    )
  throw Error('Unknown list')
}
