import { sessionPort } from './session.server'
import { withIdentityStores } from '../../modules/identity/infrastructure/identity-store.di'
import { handleCollaborationGovernance } from '../../modules/collaboration/adapters/collaboration-governance.inbound'
import { prepareDeparture } from '../../modules/collaboration/application/collaboration-repository.commands'
import type { RepositoryInput } from '../../modules/collaboration/application/collaboration-repository.commands'
import { repositoryAccess } from '../../modules/collaboration/application/collaboration-repository.queries'
import { handleEnterpriseGovernance } from '../../modules/enterprise/adapters/enterprise-governance.inbound'
import type { EnterpriseInput } from '../../modules/enterprise/application/enterprise-enterprise.commands'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import {
  changeAccountStatus,
  handleAccountMethods,
  handleAccountSessions,
  isEligibleAccount,
} from '../../modules/identity/application/identity-account.services'
import { createUserDirectory } from '../../modules/identity/application/identity-directory.services'
import { handleOperationsGovernance } from '../../modules/operations/adapters/operations-governance.inbound'
import type { AttendanceInput } from '../../modules/operations/ports/operations-attendance.ports'
import type { ResourceInput } from '../../modules/operations/ports/operations-resources-input.ports'
import type { ScheduleInput } from '../../modules/operations/ports/operations-schedule.ports'
import { handleOrganizationGovernance } from '../../modules/organization/adapters/organization-governance.inbound'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
import type { Input } from '../../modules/organization/application/organization-govern.commands'
import { login } from '../../modules/organization/domain/organization-login.value-objects'
import { digest } from '../../platform/session/session.server'
import { authorizeRequest } from '../../platform/authorization/gate.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { sessions } from '../../infrastructure/firebase/session.server'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { operationsStore } from '../../modules/operations/infrastructure/operations-store.di'

async function withGovernanceStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    store: ReturnType<typeof sessions>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    schedules: ReturnType<typeof operationsStore>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      accountStore(db, tx),
      sessions(db, tx),
      registry(db, tx),
      catalog(db, tx),
      groups(db, tx),
      operationsStore(db, tx),
    ),
  )
}

// Trusted operations only. No public route accepts status changes.
export async function changeStatus(userId: string, status: 'active' | 'suspended') {
  await withIdentityStores((accounts, store) =>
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
  const { op, id } = input
  if (
    op === 'methods' ||
    op === 'unlink' ||
    op === 'sessions' ||
    op === 'logoutAll' ||
    op === 'end'
  ) {
    return withIdentityStores(async (accounts, store) => {
      const now = Date.now()
      const snapshot = await store.read(key)
      const request = await authorizeRequest(
        crypto.randomUUID(),
        resolvePrincipal(snapshot, now),
        (p) => isEligibleAccount(accounts, p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const sessionAccess = sessionPort(store)
      if (op === 'methods' || op === 'unlink')
        return handleAccountMethods(accounts, sessionAccess, actor, key, op, id, now)
      return handleAccountSessions(sessionAccess, actor, key, op, id, now)
    })
  }
  return withGovernanceStores(
    async (accounts, store, organizations, repositories, enterprises, schedules) => {
      const now = Date.now()
      const snapshot = await store.read(key)
      const eligible = (userId: string) => isEligibleAccount(accounts, userId)
      const request = await authorizeRequest(
        crypto.randomUUID(),
        resolvePrincipal(snapshot, now),
        (p) => eligible(p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const access = accessQuery(organizations)
      const enterpriseScope = scopeQuery(enterprises, access)

      if (op === 'resource' || op === 'attendance' || op === 'operations') {
        const repoAccess = repositoryAccess(repositories, access, actor, enterpriseScope)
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
