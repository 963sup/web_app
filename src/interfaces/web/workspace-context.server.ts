import { isEligibleAccount } from '../../modules/identity/application/identity-account.services'
import { authorizeRequest } from '../../platform/authorization/gate.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { sessions as sessionStore } from '../../infrastructure/firebase/session.server'

export type WorkspaceTransaction = [
  db: Parameters<typeof accountStore>[0],
  tx: Parameters<typeof accountStore>[1],
]
export async function workspaceContext(key: string, now: number, [db, tx]: WorkspaceTransaction) {
  const accounts = accountStore(db, tx)
  const store = sessionStore(db, tx)
  const snapshot = await store.read(key)
  const eligible = (id: string) => isEligibleAccount(accounts, id)
  const request = await authorizeRequest(
    crypto.randomUUID(),
    resolvePrincipal(snapshot, now),
    (p) => eligible(p.userId),
  )
  if (!request?.principal) throw Error('Denied')
  const actor = request.principal.userId
  return { actor, now }
}
export type WorkspaceContext = Awaited<ReturnType<typeof workspaceContext>>
