import { repositoryAccess } from '../../../modules/collaboration/application/collaboration-repository.queries'
import { scopeQuery } from '../../../modules/enterprise/application/enterprise-scope.queries'
import {
  exchangeIdentitySession,
  loadCurrentAccountView,
  resolveActiveBotAccount,
} from '../../../modules/identity/application/identity-account.services'
import type { Action, VerifiedProof } from '../../../modules/identity/ports/identity-exchange.ports'
import { handleOperationsBotAttendance } from '../../../modules/operations/adapters/operations-governance.inbound'
import { accessQuery } from '../../../modules/organization/application/organization-access.queries'
import { digest } from '../../../platform/session/session.server'
import { authorizeRequest } from './request.server'
import { withIdentity, sessionPort } from './root.server'

export async function exchange(action: Action, input: VerifiedProof, previous: string | null) {
  return withIdentity((accounts, store) =>
    exchangeIdentitySession(accounts, sessionPort(store), action, input, previous, Date.now()),
  )
}

export async function current(
  token: string,
): Promise<Awaited<ReturnType<typeof loadCurrentAccountView>>> {
  const key = await digest(token)
  return withIdentity(async (accounts, store) => {
    const session = await store.read(key)
    if (!session) return null
    let view: Awaited<ReturnType<typeof loadCurrentAccountView>> = null
    const request = await authorizeRequest(
      crypto.randomUUID(),
      session,
      Date.now(),
      async (principal) => {
        view = await loadCurrentAccountView(accounts, principal.userId)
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
  return withIdentity(
    async (accounts, _store, organizations, repositories, enterprises, schedules) => {
      const id = await resolveActiveBotAccount(accounts, digest, provider, issuer, subject)
      if (!id) return false
      if (!command) return true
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
