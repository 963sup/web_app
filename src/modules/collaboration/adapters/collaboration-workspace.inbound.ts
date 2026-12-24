import { repositoryGrantChoices } from './collaboration-governance.inbound'
import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { repository } from '../application/collaboration-repository.commands'

export type CollaborationWorkspaceInput = {
  op: 'repo' | 'repoAction'
  owner?: string
  repo?: string
  action?: string
  target?: string
  level?: string
  description?: string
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

  if (input.op === 'repo') {
    const detail = (await repository(
      repositories,
      access,
      actor,
      { action: 'view', kind: resolved.kind, ownerId: resolved.targetId, name: input.repo },
      eligible,
      enterpriseScope,
    )) as {
      owner: string
      name: string
      description: string
      repositoryId: string
      permission: 'read' | 'write' | 'admin'
      relationship: string
      affiliated: boolean
      visibility: 'internal' | 'private'
    }
    const rawGrants =
      detail.permission === 'admin'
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
      ownerHandle: resolved.slug,
      ownerKind: resolved.kind,
      name: detail.name,
      description: detail.description,
      permission: detail.permission,
      affiliated: detail.affiliated,
      visibility: detail.visibility,
      grants,
      grantChoices:
        detail.permission === 'admin'
          ? await repositoryGrantChoices(deps, actor, {
              kind: resolved.kind,
              ownerId: resolved.targetId,
              name: input.repo,
            })
          : { teams: [], enterpriseTeams: [] },
      canWrite: detail.permission === 'write' || detail.permission === 'admin',
      canAdmin: detail.permission === 'admin',
    }
  }

  const action = typeof input.action === 'string' ? input.action : ''
  const target =
    action === 'grant' || action === 'revoke'
      ? await directory.resolveUserTarget(input.target)
      : input.target
  return repository(
    repositories,
    access,
    actor,
    {
      action,
      kind: resolved.kind,
      ownerId: resolved.targetId,
      name: input.repo,
      target,
      level: input.level,
      description: input.description,
    },
    eligible,
    enterpriseScope,
  )
}
