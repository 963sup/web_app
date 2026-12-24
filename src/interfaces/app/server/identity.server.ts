import { repositoryAccess } from '../../../modules/collaboration/application/collaboration-repository.queries'
import { scopeQuery } from '../../../modules/enterprise/application/enterprise-scope.queries'
import { currentAccount } from '../../../modules/identity/application/identity-current-account.queries'
import { exchangeAccount } from '../../../modules/identity/application/identity-exchange.commands'
import { accountId } from '../../../modules/identity/domain/identity-account-id.value-objects'
import { externalIdentity } from '../../../modules/identity/domain/identity-external-identity.value-objects'
import type { Action, VerifiedProof } from '../../../modules/identity/ports/identity-exchange.ports'
import { handleOperationsBotAttendance } from '../../../modules/operations/adapters/operations-governance.inbound'
import { accessQuery } from '../../../modules/organization/application/organization-access.queries'
import { digest, issue, recentActor } from '../../../platform/session/session.server'
import { authorizeRequest } from './request.server'
import { withIdentity } from './root.server'

export async function exchange(action: Action, input: VerifiedProof, previous: string | null) {
  const identity = externalIdentity(input.provider, input.issuer, input.subject)
  const key = await digest(identity.key)
  const proof = await digest(JSON.stringify([identity.key, input.proof]))
  const old = previous ? await digest(previous) : null
  return withIdentity(async (accounts, store) => {
    const actor = action === 'bind' && old ? await recentActor(store, old, Date.now()) : null
    await accounts.reserve(proof)
    const repo = await accounts.claim(key)
    const userId = await exchangeAccount(repo, action, identity, actor, Date.now())
    accounts.consume(proof, userId)
    if (old) store.revoke(old)
    const token = await issue(store, userId, Date.now())
    return { userId, token }
  })
}
export async function current(token: string): Promise<ReturnType<typeof currentAccount>> {
  const key = await digest(token)
  return withIdentity(async (accounts, store) => {
    const session = await store.read(key)
    if (!session) return null
    let view: ReturnType<typeof currentAccount> = null
    const request = await authorizeRequest(
      crypto.randomUUID(),
      session,
      Date.now(),
      async (principal) => {
        view = currentAccount(await accounts.load(accountId(principal.userId)), principal.userId)
        return view !== null
      },
    )
    return request ? view : null
  })
}
export async function logout(token: string) {
  const key = await digest(token)
  await withIdentity((_, store) => {
    store.revoke(key)
    return Promise.resolve()
  })
}
export async function botAccount(
  provider: 'line' | 'telegram',
  issuer: string,
  subject: string,
  command?: { action: string; org: string; id: string },
) {
  const identity = externalIdentity(provider, issuer, subject)
  const key = await digest(identity.key)
  return withIdentity(
    async (accounts, _store, organizations, repositories, enterprises, schedules) => {
      const id = await accounts.ownerOf(key)
      if (!id) return false
      const account = await accounts.load(accountId(id))
      const active = Boolean(
        currentAccount(account, id) &&
        account?.bindings.some((b) => b.identity.key === identity.key),
      )
      if (!command || !active) return active
      const access = accessQuery(organizations)
      const repoAccess = repositoryAccess(repositories, access, id, scopeQuery(enterprises, access))
      return handleOperationsBotAttendance(
        { schedules, access, repoAccess },
        id,
        command,
        Date.now(),
      )
    },
  )
}
