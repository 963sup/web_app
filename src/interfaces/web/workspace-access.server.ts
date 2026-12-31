import { anyRepositoryAccess } from '../../modules/collaboration/application/collaboration-repository.queries'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import { isEligibleAccount } from '../../modules/identity/application/identity-account.services'
import { createUserDirectory } from '../../modules/identity/application/identity-directory.services'
import { accountId } from '../../modules/identity/domain/identity-account-id.value-objects'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
import { login } from '../../modules/organization/domain/organization-login.value-objects'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'

import type { WorkspaceTransaction } from './workspace-context.server'

export function directoryAccess(transaction: WorkspaceTransaction) {
  const accounts = accountStore(...transaction)
  const organizations = registry(...transaction)
  const eligible = (id: string) => isEligibleAccount(accounts, id)
  const lookupOrg = async (slug: string) => (await organizations.load(login(slug))) ?? null
  const directory = createUserDirectory(accounts, lookupOrg)
  const ownerHandle = async (id: string) => (await accounts.load(accountId(id)))?.handle ?? id

  return { accounts, organizations, eligible, lookupOrg, directory, ownerHandle }
}
export function repositoryAccess(transaction: WorkspaceTransaction, actor: string) {
  const people = directoryAccess(transaction)
  const repositories = catalog(...transaction)
  const enterprises = groups(...transaction)
  const access = accessQuery(people.organizations)
  const enterpriseScope = scopeQuery(enterprises, access)
  const repoAccess = anyRepositoryAccess(repositories, access, actor, enterpriseScope)
  return { ...people, repositories, enterprises, access, enterpriseScope, repoAccess }
}
