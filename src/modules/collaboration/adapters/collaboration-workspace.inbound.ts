import { repositoryGrantChoices } from './collaboration-governance.inbound'
import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { repository } from '../application/collaboration-repository.commands'
import type { view } from '../application/collaboration-repository.queries'

export type CollaborationWorkspaceInput = {
  op: 'repo'
  owner?: string
  repo?: string
}

export async function handleCollaborationWorkspace(
  deps: {
    repositories: Parameters<typeof repository>[0]
    access: OrganizationAccess
    enterpriseScope: EnterpriseScope
    eligible: Parameters<typeof repository>[4]
    directory: UserDirectoryPort
    organizationTeams: (org: string) => Promise<Array<string>>
    enterpriseTeams: (org: string) => Promise<Array<string>>
  },
  actor: string,
  input: CollaborationWorkspaceInput,
) {
  const { repositories, access, enterpriseScope, eligible, directory } = deps
  const resolved = await directory.resolveOwner(input.owner)

  const detail = (await repository(
    repositories,
    access,
    actor,
    { action: 'view', kind: resolved.kind, ownerId: resolved.targetId, name: input.repo },
    eligible,
    enterpriseScope,
  )) as Awaited<ReturnType<typeof view>>
  const rawGrants = detail.abilities.admin
    ? ((await repository(
        repositories,
        access,
        actor,
        {
          action: 'access',
          kind: resolved.kind,
          ownerId: resolved.targetId,
          name: input.repo,
        },
        eligible,
        enterpriseScope,
      )) as Array<{ type: string; target: string; level: string }>)
    : []
  const grants = await Promise.all(
    rawGrants.map(async (g) => ({
      ...g,
      label:
        g.type === 'user' || g.type === 'outside'
          ? await directory.displayUser(g.target)
          : g.target,
    })),
  )
  return {
    repositoryId: detail.repositoryId,
    ownerId: resolved.targetId,
    ownerHandle: resolved.slug,
    ownerKind: resolved.kind,
    name: detail.name,
    description: detail.description,
    permission: detail.permission,
    affiliated: detail.affiliated,
    archived: detail.archived,
    visibility: detail.visibility,
    allowInternalRepositories: detail.allowInternalRepositories,
    allowOutsideCollaborators: detail.controls.outside,
    grants,
    grantChoices: detail.abilities.admin
      ? await repositoryGrantChoices(deps, actor, {
          kind: resolved.kind,
          ownerId: resolved.targetId,
          name: input.repo,
        })
      : { teams: [], enterpriseTeams: [] },
    revision: detail.revision,
    base: detail.base,
    sources: await Promise.all(
      detail.sources.map(async (s) => ({
        ...s,
        target: s.kind === 'user' ? await directory.displayUser(s.target) : s.target,
      })),
    ),
    canTransfer: detail.controls.transfer,
    canVisibility: detail.controls.visibility,
    canWrite: !detail.archived && detail.abilities.maintain,
    canAdmin: detail.abilities.admin,
  }
}
