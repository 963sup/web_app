import {
  prepareDeparture,
  repository,
} from '../../../modules/collaboration/application/collaboration-repository.commands'
import type { RepositoryInput } from '../../../modules/collaboration/application/collaboration-repository.commands'
import { repositoryAccess } from '../../../modules/collaboration/application/collaboration-repository.queries'
import { enterprise } from '../../../modules/enterprise/application/enterprise-enterprise.commands'
import type { EnterpriseInput } from '../../../modules/enterprise/application/enterprise-enterprise.commands'
import { scopeQuery } from '../../../modules/enterprise/application/enterprise-scope.queries'
import {
  changeAccountStatus,
  handleAccountMethods,
  handleAccountSessions,
} from '../../../modules/identity/application/identity-account.services'
import { currentAccount } from '../../../modules/identity/application/identity-current-account.queries'
import { createUserDirectory } from '../../../modules/identity/application/identity-directory.services'
import { accountId } from '../../../modules/identity/domain/identity-account-id.value-objects'
import type { IdentitySessionPort } from '../../../modules/identity/ports/identity-session.ports'
import { handleOperationsGovernance } from '../../../modules/operations/adapters/operations-governance.inbound'
import type { AttendanceInput } from '../../../modules/operations/ports/operations-attendance.ports'
import type { ResourceInput } from '../../../modules/operations/ports/operations-resources-input.ports'
import type { ScheduleInput } from '../../../modules/operations/ports/operations-schedule.ports'
import { accessQuery } from '../../../modules/organization/application/organization-access.queries'
import { govern } from '../../../modules/organization/application/organization-govern.commands'
import type { Input } from '../../../modules/organization/application/organization-govern.commands'
import { login } from '../../../modules/organization/domain/organization-login.value-objects'
import { resolvePrincipal } from '../../../platform/session/principal.server'
import { digest, recentActor } from '../../../platform/session/session.server'
import type { SessionStore } from '../../../platform/session/store.port'
import { authorizeRequest } from './request.server'
import { withIdentity } from './root.server'

function sessionPort(store: SessionStore): IdentitySessionPort {
  return {
    async list(userId, nowMs) {
      const entries = await store.list(userId)
      return entries.map((e) => ({
        key: e.key,
        issuedAtMs: e.value.issuedAtMs,
        expiresAtMs: e.value.expiresAtMs,
        active: Boolean(resolvePrincipal(e.value, nowMs)),
      }))
    },
    revoke: (key) => store.revoke(key),
    recentActor: (key, nowMs) => recentActor(store, key, nowMs),
    digest,
  }
}

// Trusted operations only. No public route accepts status changes.
export async function changeStatus(userId: string, status: 'active' | 'suspended') {
  await withIdentity((accounts, store) =>
    changeAccountStatus(accounts, sessionPort(store), userId, status, Date.now()),
  )
}

export async function manage(
  token: string,
  input: Input &
    RepositoryInput &
    EnterpriseInput &
    ScheduleInput &
    AttendanceInput &
    ResourceInput,
) {
  const key = await digest(token)
  return withIdentity(
    async (accounts, store, organizations, repositories, enterprises, schedules) => {
      const now = Date.now()
      const snapshot = await store.read(key)
      const eligible = async (id: string) =>
        Boolean(currentAccount(await accounts.load(accountId(id)), id))
      const request = await authorizeRequest(crypto.randomUUID(), snapshot, now, (p) =>
        eligible(p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const { op, id } = input
      const sessions = sessionPort(store)

      if (op === 'methods' || op === 'unlink') {
        return handleAccountMethods(accounts, sessions, actor, key, op, id, now)
      }
      if (op === 'sessions' || op === 'logoutAll' || op === 'end') {
        return handleAccountSessions(sessions, actor, key, op, id, now)
      }

      const access = accessQuery(organizations)
      const enterpriseScope = scopeQuery(enterprises, access)
      const repoAccess = repositoryAccess(repositories, access, actor, enterpriseScope)

      if (op === 'resource' || op === 'attendance' || op === 'operations') {
        return handleOperationsGovernance(
          { schedules, access, repoAccess, eligible },
          actor,
          { ...input, op },
          now,
        )
      }

      const directory = createUserDirectory(
        accounts,
        async (slug) => (await organizations.load(login(slug))) ?? null,
      )
      const resolveTarget = async (raw?: string) => {
        if (typeof raw !== 'string') return raw
        return raw.trim().startsWith('@') ? directory.resolveUserTarget(raw) : raw
      }

      if (op === 'enterprise') {
        const target =
          input.action === 'add' || input.action === 'drop'
            ? await resolveTarget(input.target)
            : input.target
        return enterprise(enterprises, access, actor, { ...input, target }, eligible)
      }
      if (op === 'repository') {
        const target =
          input.action === 'grant' || input.action === 'revoke'
            ? await resolveTarget(input.target)
            : input.target
        return repository(
          repositories,
          access,
          actor,
          { ...input, target },
          eligible,
          enterpriseScope,
        )
      }
      const target = await resolveTarget(input.target)
      const resolvedInput = target === input.target ? input : { ...input, target }
      if (op === 'remove' || (op === 'team' && input.action === 'delete')) {
        const org = access.scope(input.org ?? '')
        if ((await access.role(org, actor)) !== 'owner') throw Error('Denied')
        const cleanup =
          op === 'remove'
            ? await prepareDeparture(repositories, org, 'user', resolvedInput.target ?? '')
            : await prepareDeparture(repositories, org, 'team', access.scope(input.team ?? ''))
        const result = await govern(organizations, actor, resolvedInput, eligible)
        cleanup()
        return result
      }
      return govern(organizations, actor, resolvedInput, eligible)
    },
  )
}
