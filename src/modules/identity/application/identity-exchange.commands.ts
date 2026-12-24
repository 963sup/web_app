import { accountId } from '../domain/identity-account-id.value-objects'
import { access, bind, register } from '../domain/identity-account.aggregates'
import type { AccountRepository } from '../domain/identity-account.repositories'
import type { Identity } from '../domain/identity-external-identity.value-objects'
import type { Action } from '../ports/identity-exchange.ports'

export async function exchangeAccount(
  repo: AccountRepository,
  action: Action,
  identity: Identity,
  actor: string | null,
  now: number,
) {
  const owner = repo.owner
  if ((action === 'login' || action === 'register') && !owner) {
    const created = register(accountId(crypto.randomUUID()), identity, now)
    repo.save(created)
    return created.id
  }
  const id = action === 'bind' ? actor : owner
  if (!id || (owner && owner !== id)) throw Error('Denied')
  const account = await repo.load(accountId(id))
  if (!account || !access(account, id)) throw Error('Denied')
  if (action === 'bind') repo.save(bind(account, accountId(id), identity, now))
  else if (!account.bindings.some((b) => b.identity.key === identity.key)) throw Error('Denied')
  return account.id
}
