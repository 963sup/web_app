import { handleCollaborationGovernance } from '../../../modules/collaboration/adapters/collaboration-governance.inbound'
import { prepareDeparture } from '../../../modules/collaboration/application/collaboration-repository.commands'
import type { RepositoryInput } from '../../../modules/collaboration/application/collaboration-repository.commands'
import { repositoryAccess } from '../../../modules/collaboration/application/collaboration-repository.queries'
import { handleEnterpriseGovernance } from '../../../modules/enterprise/adapters/enterprise-governance.inbound'
import type { EnterpriseInput } from '../../../modules/enterprise/application/enterprise-enterprise.commands'
import { scopeQuery } from '../../../modules/enterprise/application/enterprise-scope.queries'
import {
  changeAccountStatus,
  handleAccountMethods,
  handleAccountSessions,
  isEligibleAccount,
} from '../../../modules/identity/application/identity-account.services'
import { createUserDirectory } from '../../../modules/identity/application/identity-directory.services'
import type { IdentitySessionPort } from '../../../modules/identity/ports/identity-session.ports'
import { handleOperationsGovernance } from '../../../modules/operations/adapters/operations-governance.inbound'
import type { AttendanceInput } from '../../../modules/operations/ports/operations-attendance.ports'
import type { ResourceInput } from '../../../modules/operations/ports/operations-resources-input.ports'
import type { ScheduleInput } from '../../../modules/operations/ports/operations-schedule.ports'
import { handleOrganizationGovernance } from '../../../modules/organization/adapters/organization-governance.inbound'
import { accessQuery } from '../../../modules/organization/application/organization-access.queries'
import type { Input } from '../../../modules/organization/application/organization-govern.commands'
import { login } from '../../../modules/organization/domain/organization-login.value-objects'
import { resolvePrincipal } from '../../../platform/session/principal.server'
import { digest, issue, recentActor } from '../../../platform/session/session.server'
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
    issue: (userId, nowMs) => issue(store, userId, nowMs),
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
      const eligible = (id: string) => isEligibleAccount(accounts, id)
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

      if (op === 'enterprise') {
        return handleEnterpriseGovernance(
          { enterprises, access, eligible, directory },
          actor,
          input,
        )
      }
      if (op === 'repository') {
        return handleCollaborationGovernance(
          { repositories, access, enterpriseScope, eligible, directory },
          actor,
          input,
        )
      }
      return handleOrganizationGovernance(
        {
          organizations,
          access,
          eligible,
          directory,
          prepareCleanup: (org, kind, target) => prepareDeparture(repositories, org, kind, target),
        },
        actor,
        input,
      )
    },
  )
}
