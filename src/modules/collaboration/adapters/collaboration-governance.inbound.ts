import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { repository } from '../application/collaboration-repository.commands'
import type { RepositoryInput } from '../application/collaboration-repository.commands'

async function resolveOptionalHandle(directory: UserDirectoryPort, raw?: string) {
  if (typeof raw !== 'string') return raw
  return raw.trim().startsWith('@') ? directory.resolveUserTarget(raw) : raw
}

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
  const target =
    input.action === 'grant' || input.action === 'revoke'
      ? await resolveOptionalHandle(deps.directory, input.target)
      : input.target
  return repository(
    deps.repositories,
    deps.access,
    actor,
    { ...input, target },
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
