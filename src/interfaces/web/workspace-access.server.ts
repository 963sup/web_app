import { businessAccess, businessGrants } from '../../modules/authorization/server'
import { membershipReader, membershipStore } from '../../modules/membership/server'
import { enterpriseTeams, teamDirectory } from '../../modules/team/server'
import { authorizeRepository, catalog } from '../../modules/collaboration/server'
import { groups, scopeQuery } from '../../modules/enterprise/server'
import {
  accountId,
  accounts as accountStore,
  createUserDirectory,
  isEligibleAccount,
} from '../../modules/identity/server'
import { login, registry } from '../../modules/organization/server'

import type { WorkspaceTransaction } from './workspace-context.server'

export function organizationRegistry(...transaction: WorkspaceTransaction) {
  const directory = teamDirectory(...transaction)
  return registry(
    ...transaction,
    {
      ...directory,
      teams(org) {
        const store = directory.teams(org)
        return {
          ...store,
          async delegated(team: string) {
            const key = await store.version(team)
            return (await businessGrants(...transaction, org).read()).items.some(
              (g) => g.kind === 'team' && g.subject === key,
            )
          },
        }
      },
    },
    membershipStore(...transaction),
  )
}
export function directoryAccess(transaction: WorkspaceTransaction) {
  const accounts = accountStore(...transaction)
  const organizations = organizationRegistry(...transaction)
  const eligible = (id: string) => isEligibleAccount(accounts, id)
  const lookupOrg = async (slug: string) => (await organizations.load(login(slug))) ?? null
  const directory = createUserDirectory(accounts)
  const ownerHandle = async (id: string) => (await accounts.load(accountId(id)))?.handle ?? id

  return { accounts, organizations, eligible, lookupOrg, directory, ownerHandle }
}
export function repositoryContext(transaction: WorkspaceTransaction) {
  const people = directoryAccess(transaction)
  const repositories = catalog(...transaction)
  const enterprises = groups(...transaction, enterpriseTeams(...transaction))
  const access = membershipReader(people.organizations)
  const enterpriseScope = scopeQuery(enterprises, access)
  return { ...people, repositories, enterprises, access, enterpriseScope }
}
export function repositoryAccess(transaction: WorkspaceTransaction, actor: string) {
  const context = repositoryContext(transaction)
  const { repositories, access, enterpriseScope } = context
  const byOrg = new Map<string, ReturnType<typeof businessAccess>>()
  function business(scope: string) {
    const org = access.scope(scope)
    let result = byOrg.get(org)
    if (!result) {
      result = businessAccess(
        org,
        actor,
        access,
        context.organizations.teams(org),
        businessGrants(...transaction, org),
        context.eligible,
        (user) => context.directory.displayUser(user),
      )
      byOrg.set(org, result)
    }
    return result
  }
  return {
    business,
    ...context,
    repoAccess: authorizeRepository(repositories, access, actor, enterpriseScope),
  }
}
