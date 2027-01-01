import { enterpriseTeams, teamDirectory } from '../../modules/team/server'
import { anyRepositoryAccess, catalog } from '../../modules/collaboration/server'
import { groups, scopeQuery } from '../../modules/enterprise/server'
import {
  accountId,
  accounts as accountStore,
  createUserDirectory,
  isEligibleAccount,
} from '../../modules/identity/server'
import { accessQuery, login, registry } from '../../modules/organization/server'

import type { WorkspaceTransaction } from './workspace-context.server'

export function directoryAccess(transaction: WorkspaceTransaction) {
  const accounts = accountStore(...transaction)
  const organizations = registry(...transaction, teamDirectory(...transaction))
  const eligible = (id: string) => isEligibleAccount(accounts, id)
  const lookupOrg = async (slug: string) => (await organizations.load(login(slug))) ?? null
  const directory = createUserDirectory(accounts)
  const ownerHandle = async (id: string) => (await accounts.load(accountId(id)))?.handle ?? id

  return { accounts, organizations, eligible, lookupOrg, directory, ownerHandle }
}
export function repositoryAccess(transaction: WorkspaceTransaction, actor: string) {
  const people = directoryAccess(transaction)
  const repositories = catalog(...transaction)
  const enterprises = groups(...transaction, enterpriseTeams(...transaction))
  const access = accessQuery(people.organizations)
  const enterpriseScope = scopeQuery(enterprises, access)
  const repoAccess = anyRepositoryAccess(repositories, access, actor, enterpriseScope)
  return { ...people, repositories, enterprises, access, enterpriseScope, repoAccess }
}
