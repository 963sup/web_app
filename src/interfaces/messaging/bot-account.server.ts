import { withIdentityStores } from '../../modules/identity/infrastructure/identity-store.di'
import { repositoryAccess } from '../../modules/collaboration/application/collaboration-repository.queries'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import { resolveActiveBotAccount } from '../../modules/identity/application/identity-account.services'
import { handleOperationsBotAttendance } from '../../modules/operations/adapters/operations-governance.inbound'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
import { digest } from '../../platform/session/session.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { operationsStore } from '../../modules/operations/infrastructure/operations-store.di'

async function withBotAttendanceStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    schedules: ReturnType<typeof operationsStore>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      accountStore(db, tx),
      registry(db, tx),
      catalog(db, tx),
      groups(db, tx),
      operationsStore(db, tx),
    ),
  )
}

export async function botAccount(
  provider: 'line' | 'telegram',
  issuer: string,
  subject: string,
  command?: { action: string; org: string; id: string },
) {
  if (!command)
    return withIdentityStores(async (accounts) =>
      Boolean(await resolveActiveBotAccount(accounts, digest, provider, issuer, subject)),
    )
  return withBotAttendanceStores(
    async (accounts, organizations, repositories, enterprises, schedules) => {
      const id = await resolveActiveBotAccount(accounts, digest, provider, issuer, subject)
      if (!id) return false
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
