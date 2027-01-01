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
  const { repositories, access, eligible, enterpriseScope, directory } = deps
  const execute = (command: RepositoryInput) =>
    repository(repositories, access, actor, command, eligible, enterpriseScope)
  if (input.action === 'grantChoices') {
    await execute({ ...input, action: 'access' })
    if (input.kind !== 'organization') return { teams: [], enterpriseTeams: [] }
    const org = access.scope(input.ownerId ?? '')
    return {
      teams: await deps.organizationTeams(org),
      enterpriseTeams: await deps.enterpriseTeams(org),
    }
  }
  async function resolveOwner(kind?: string, id?: string) {
    if (kind !== 'personal' || id === undefined || /^[a-f0-9-]{36}$/.test(id)) return id
    const resolved = await directory.resolveOwner(id)
    if (resolved.kind !== 'personal') throw Error('Denied')
    return resolved.targetId
  }
  const ownerId = await resolveOwner(input.kind, input.ownerId)
  const target =
    input.action === 'grant' || input.action === 'revoke'
      ? await directory.resolveUserTarget(input.target)
      : input.target
  const targetOwnerId =
    input.action === 'transfer'
      ? await resolveOwner(input.targetKind, input.targetOwnerId)
      : input.targetOwnerId
  return execute({ ...input, ownerId, target, targetOwnerId })
}
