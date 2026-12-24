import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { enterprise } from '../application/enterprise-enterprise.commands'
import type { EnterpriseInput } from '../application/enterprise-enterprise.commands'

async function resolveOptionalHandle(directory: UserDirectoryPort, raw?: string) {
  if (typeof raw !== 'string') return raw
  return raw.trim().startsWith('@') ? directory.resolveUserTarget(raw) : raw
}

export async function handleEnterpriseGovernance(
  deps: {
    enterprises: Parameters<typeof enterprise>[0]
    access: OrganizationAccess
    eligible: Parameters<typeof enterprise>[4]
    directory: UserDirectoryPort
  },
  actor: string,
  input: EnterpriseInput,
) {
  const target =
    input.action === 'add' || input.action === 'drop'
      ? await resolveOptionalHandle(deps.directory, input.target)
      : input.target
  return enterprise(deps.enterprises, deps.access, actor, { ...input, target }, deps.eligible)
}
