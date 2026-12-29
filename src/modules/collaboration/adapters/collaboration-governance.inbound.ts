import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { repository } from '../application/collaboration-repository.commands'
import type { RepositoryInput } from '../application/collaboration-repository.commands'

export async function handleCollaborationGovernance(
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
  input: RepositoryInput,
) {
  if (input.action === 'grantChoices') return repositoryGrantChoices(deps, actor, input)
  const rawOwnerId = input.ownerId
  const ownerId =
    input.kind === 'personal' &&
    typeof rawOwnerId === 'string' &&
    !/^[a-f0-9-]{36}$/.test(rawOwnerId)
      ? await (async () => {
          const resolved = await deps.directory.resolveOwner(rawOwnerId)
          if (resolved.kind !== 'personal') throw Error('Denied')
          return resolved.targetId
        })()
      : rawOwnerId
  const target =
    input.action === 'grant' || input.action === 'revoke'
      ? await deps.directory.resolveUserTarget(input.target)
      : input.target
  const rawTargetOwnerId = input.targetOwnerId
  const targetOwnerId =
    input.action === 'transfer' &&
    input.targetKind === 'personal' &&
    typeof rawTargetOwnerId === 'string' &&
    !/^[a-f0-9-]{36}$/.test(rawTargetOwnerId)
      ? await (async () => {
          const resolved = await deps.directory.resolveOwner(rawTargetOwnerId)
          if (resolved.kind !== 'personal') throw Error('Denied')
          return resolved.targetId
        })()
      : rawTargetOwnerId
  return repository(
    deps.repositories,
    deps.access,
    actor,
    { ...input, ownerId, target, targetOwnerId },
    deps.eligible,
    deps.enterpriseScope,
  )
}

export async function repositoryGrantChoices(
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
  input: RepositoryInput,
) {
  await repository(
    deps.repositories,
    deps.access,
    actor,
    { ...input, action: 'access' },
    deps.eligible,
    deps.enterpriseScope,
  )
  if (input.kind !== 'organization') return { teams: [], enterpriseTeams: [] }
  const org = deps.access.scope(input.ownerId ?? '')
  return {
    teams: await deps.organizationTeams(org),
    enterpriseTeams: await deps.enterpriseTeams(org),
  }
}
