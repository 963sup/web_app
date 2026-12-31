import { handleAchievementsWorkspace } from '../../modules/achievements/adapters/achievements-workspace.inbound'
import { internalRepositories } from '../../modules/collaboration/application/collaboration-repository.queries'
import { handleEnterpriseWorkspace } from '../../modules/enterprise/adapters/enterprise-workspace.inbound'
import { canManageEnterprise } from '../../modules/enterprise/application/enterprise-scope.queries'
import {
  accountPins,
  loadCurrentAccountView,
  updatePublicProfile,
} from '../../modules/identity/application/identity-account.services'
import { claimUserHandle } from '../../modules/identity/application/identity-directory.services'
import type { WorkspaceRequest } from './workspace-contract'
import { handleOrganizationTeamWorkspace } from '../../modules/organization/adapters/organization-workspace.inbound'
import {
  canManageOrganization,
  organizationAuthority,
  searchDirectory,
} from '../../modules/organization/application/organization-access.queries'
import { login } from '../../modules/organization/domain/organization-login.value-objects'
import { handleSocialWorkspace } from '../../modules/social/adapters/social-workspace.inbound'
import type { WorkspaceContext } from './workspace-context.server'

export async function dispatchDirectory(
  {
    accounts,
    organizations,
    repositories,
    enterprises,
    social,
    achievements,
    audit,
    now,
    eligible,
    actor,
    access,
    lookupOrg,
    directory,
  }: Pick<
    WorkspaceContext,
    | 'accounts'
    | 'organizations'
    | 'repositories'
    | 'enterprises'
    | 'social'
    | 'achievements'
    | 'audit'
    | 'now'
    | 'eligible'
    | 'actor'
    | 'access'
    | 'lookupOrg'
    | 'directory'
  >,
  input: Extract<
    WorkspaceRequest,
    {
      op:
        | 'updatePublicProfile'
        | 'pins'
        | 'claimHandle'
        | 'directorySearch'
        | 'followOrganization'
        | 'social'
        | 'achievements'
        | 'audit'
        | 'team'
        | 'enterprise'
    }
  >,
) {
  const { op } = input
  if (op === 'updatePublicProfile') return updatePublicProfile(accounts, actor, input.profile)
  if (op === 'pins') {
    if (input.expectedUser !== actor) throw Error('Denied')
    return accountPins(accounts, actor, input.action, input.target, input.adjacent)
  }
  if (op === 'claimHandle') {
    return claimUserHandle(accounts, lookupOrg, actor, input.handle)
  }

  if (op === 'directorySearch')
    return searchDirectory(
      organizations,
      actor,
      input.search,
      async (id) => (await loadCurrentAccountView(accounts, id))?.handle,
    )
  if (op === 'followOrganization') {
    const org = login(input.org)
    if (
      input.active &&
      (!(await organizationAuthority(access, org, actor)).canRead ||
        !(await organizations.load(org)))
    )
      throw Error('Denied')
    await social.setOrgFollow(actor, org, input.active, now)
    return { following: input.active }
  }
  if (op === 'team') {
    return handleOrganizationTeamWorkspace(
      { organizations, access, eligible, directory },
      actor,
      input,
    )
  }

  if (op === 'social') {
    return handleSocialWorkspace({ social, directory }, actor, input, now)
  }

  if (op === 'achievements') {
    return handleAchievementsWorkspace({ achievements, directory }, input)
  }

  if (op === 'audit') {
    const scopeKind = input.scopeKind
    const scopeId = input.scopeId.trim().toLowerCase()
    if (!scopeId) throw Error('Invalid audit scope')
    if (scopeKind === 'enterprise') {
      if (!(await canManageEnterprise(enterprises, actor, scopeId))) {
        throw Error('Denied')
      }
    } else {
      if (!(await canManageOrganization(access, scopeId, actor))) {
        throw Error('Denied')
      }
    }
    const entries = await audit.list({
      scopeKind,
      scopeId,
      limit: input.limit,
    })
    return Promise.all(
      entries.map(async (entry) => ({
        id: entry.id,
        actorLabel: entry.actorId ? await directory.displayUser(entry.actorId) : 'system',
        action: entry.action,
        outcome: entry.outcome,
        targetKind: entry.target.kind,
        targetId: entry.target.id,
        occurredAtMs: entry.occurredAtMs,
        summary: entry.summary,
      })),
    )
  }

  return handleEnterpriseWorkspace(
    {
      enterprises,
      access,
      eligible,
      directory,
      internalRepositories: (org, id) => internalRepositories(repositories, org, id),
    },
    actor,
    input,
  )
}
