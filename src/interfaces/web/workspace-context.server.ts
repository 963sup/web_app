import { actionsStore } from './actions.server'
import { achievementStore } from '../../modules/achievements/adapters/achievements-grant.outbound'
import {
  anyRepositoryAccess,
  repositoryAssigneeEligibility,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import { isEligibleAccount } from '../../modules/identity/application/identity-account.services'
import { createUserDirectory } from '../../modules/identity/application/identity-directory.services'
import { accountId } from '../../modules/identity/domain/identity-account-id.value-objects'
import { issueLookup } from '../../modules/issues/application/issues-issue-access.queries'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
import { login } from '../../modules/organization/domain/organization-login.value-objects'
import { socialStore } from '../../modules/social/adapters/social-follow.outbound'
import { authorizeRequest } from '../../platform/authorization/gate.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { notificationStore as notificationRepository } from '../../modules/notifications/adapters/notifications-notification.outbound'
import { projectStore } from '../../modules/project/adapters/project-project.outbound'
import { discussionStore } from '../../modules/discussions/adapters/discussions-discussion.outbound'
import { issueStore } from '../../modules/issues/adapters/issues-issue.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { auditReader } from '../../infrastructure/firebase/audit.server'
import { outboxWriter } from '../../infrastructure/firebase/outbox.server'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'
import { sessions as sessionStore } from '../../infrastructure/firebase/session.server'

export async function workspaceContext(
  key: string,
  now: number,
  db: Parameters<typeof accountStore>[0],
  tx: Parameters<typeof accountStore>[1],
) {
  const accounts = accountStore(db, tx)
  const store = sessionStore(db, tx)
  const organizations = registry(db, tx)
  const repositories = catalog(db, tx)
  const enterprises = groups(db, tx)
  const issues = issueStore(db, tx)
  const projects = projectStore(db, tx)
  const sequence = sequenceStore(db, tx)
  const discussions = discussionStore(db, tx)
  const notifications = notificationRepository(db, tx)
  const social = socialStore(db, tx)
  const achievements = achievementStore(db, tx)
  const outbox = outboxWriter(db, tx)
  const audit = auditReader(db, tx)
  const actions = actionsStore(db, tx)
  const snapshot = await store.read(key)
  const eligible = (id: string) => isEligibleAccount(accounts, id)
  const request = await authorizeRequest(
    crypto.randomUUID(),
    resolvePrincipal(snapshot, now),
    (p) => eligible(p.userId),
  )
  if (!request?.principal) throw Error('Denied')
  const actor = request.principal.userId
  const access = accessQuery(organizations)
  const enterpriseScope = scopeQuery(enterprises, access)
  const repoAccess = anyRepositoryAccess(repositories, access, actor, enterpriseScope)
  const assigneeEligible = repositoryAssigneeEligibility(
    repositories,
    access,
    enterpriseScope,
    eligible,
  )
  const lookupIssue = issueLookup(issues, repoAccess)
  const lookupOrg = async (slug: string) => (await organizations.load(login(slug))) ?? null
  const directory = createUserDirectory(accounts, lookupOrg)
  const ownerHandle = async (id: string) => (await accounts.load(accountId(id)))?.handle ?? id
  return {
    accounts,
    organizations,
    repositories,
    enterprises,
    issues,
    projects,
    sequence,
    discussions,
    notifications,
    social,
    achievements,
    outbox,
    audit,
    actions,
    now,
    eligible,
    actor,
    access,
    enterpriseScope,
    repoAccess,
    assigneeEligible,
    lookupIssue,
    lookupOrg,
    directory,
    ownerHandle,
  }
}
export type WorkspaceContext = Awaited<ReturnType<typeof workspaceContext>>
