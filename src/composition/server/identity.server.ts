import { accountId } from '../../contexts/identity/domain/account-id.vo'
import { attendance } from '../../contexts/operations/application/attendance.command'
import { accessQuery } from '../../contexts/organization/application/access.query'
import { scopeQuery } from '../../contexts/enterprise/application/scope.query'
import { repositoryAccess } from '../../contexts/collaboration/application/repository.query'
import { exchangeAccount } from '../../contexts/identity/application/exchange.command'
import { currentAccount } from '../../contexts/identity/application/current-account.query'
import { externalIdentity } from '../../contexts/identity/domain/external-identity.vo'
import { digest, issue, recentActor } from '../../platform/session/session.server'
import { authorizeRequest } from './request.server'
import { withIdentity } from './root.server'
import type { Action, VerifiedProof } from '../../contexts/identity/ports/inbound/exchange.port'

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
export async function prepareLink(input: VerifiedProof) {
  const identity = externalIdentity(input.provider, input.issuer, input.subject)
  const key = await digest(identity.key)
  const receipt = await digest(JSON.stringify([identity.key, input.proof]))
  const code = crypto.randomUUID()
  const hash = await digest(code)
  return withIdentity(async (accounts) => {
    await accounts.reserve(receipt)
    const repo = await accounts.claim(key)
    if (repo.owner) throw Error('Already linked')
    accounts.consume(receipt, 'pending')
    accounts.stage(hash, identity, receipt)
    return code
  })
}
export async function acceptLink(code: string, token: string) {
  if (typeof code !== 'string' || code.length !== 36) throw Error('Invalid code')
  const hash = await digest(code)
  const old = await digest(token)
  return withIdentity(async (accounts, store) => {
    const actor = await recentActor(store, old, Date.now())
    if (!actor) throw Error('Reauthenticate')
    const { identity, receipt } = await accounts.pending(hash)
    const repo = await accounts.claim(await digest(identity.key))
    const userId = await exchangeAccount(repo, 'bind', identity, actor, Date.now())
    accounts.finish(hash, receipt, userId)
    store.revoke(old)
    return { userId, token: await issue(store, userId, Date.now()) }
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
      const org = access.scope(command.org)
      const result = await attendance(
        schedules(org),
        access,
        repositoryAccess(repositories, access, id, scopeQuery(enterprises, access)),
        org,
        id,
        command,
        Date.now(),
      )
      if ('state' in result) return result.state
      if (result.rows)
        return (
          result.rows
            .map((r) => (r && 'at' in r ? new Date(r.at).toISOString() + ' ' + r.action : ''))
            .join('\n') || '無紀錄'
        )
      return false
    },
  )
}
