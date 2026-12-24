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
  },
  actor: string,
  input: RepositoryInput,
) {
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
