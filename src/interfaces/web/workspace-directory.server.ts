import { enterpriseTeams } from '../../modules/team/server'
import { achievementStore, listAccountAchievements } from '../../modules/achievements/server'
import { membershipReader, searchDirectory } from '../../modules/membership/server'
import { canManageOrganization, organizationAuthority } from '../../modules/authorization/server'
import { handleOrganizationTeamWorkspace, login } from '../../modules/organization/server'
import { follow, socialStore } from '../../modules/social/server'
import {
  canManageEnterprise,
  groups,
  handleEnterpriseWorkspace,
} from '../../modules/enterprise/server'
import { catalog, internalRepositories } from '../../modules/collaboration/server'
import {
  accountPins,
  accounts as accountStore,
  claimUserHandle,
  loadCurrentAccountView,
  updatePublicProfile,
} from '../../modules/identity/server'
import { auditReader } from '../../infrastructure/firebase/audit.server'
import { directoryAccess } from './workspace-access.server'
import type { WorkspaceRequest } from './workspace-contract'
import type { WorkspaceContext, WorkspaceTransaction } from './workspace-context.server'

export async function dispatchDirectory(
  transaction: WorkspaceTransaction,
  { actor, now }: WorkspaceContext,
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

  if (op === 'updatePublicProfile')
    return updatePublicProfile(accountStore(...transaction), actor, input.profile)
  if (op === 'pins') {
    if (input.expectedUser !== actor) throw Error('Denied')
    return accountPins(
      accountStore(...transaction),
      actor,
      input.action,
      input.target,
      input.adjacent,
    )
  }
  const { accounts, organizations, eligible, lookupOrg, directory } = directoryAccess(transaction)
  const access = membershipReader(organizations)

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
    const social = socialStore(...transaction)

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

  if (op === 'social') return follow(socialStore(...transaction), directory, actor, input, now)
  if (op === 'achievements')
    return listAccountAchievements(achievementStore(...transaction), directory, input.target)

  if (op === 'audit') {
    const scopeKind = input.scopeKind
    const scopeId = input.scopeId.trim().toLowerCase()
    if (!scopeId) throw Error('Invalid audit scope')
    if (scopeKind === 'enterprise') {
      if (
        !(await canManageEnterprise(
          groups(...transaction, enterpriseTeams(...transaction)),
          actor,
          scopeId,
        ))
      ) {
        throw Error('Denied')
      }
    } else {
      if (!(await canManageOrganization(access, scopeId, actor))) {
        throw Error('Denied')
      }
    }
    const entries = await auditReader(...transaction).list({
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
      enterprises: groups(...transaction, enterpriseTeams(...transaction)),
      access,
      eligible,
      directory,
      internalRepositories: (org, id) => internalRepositories(catalog(...transaction), org, id),
    },
    actor,
    input,
  )
}
