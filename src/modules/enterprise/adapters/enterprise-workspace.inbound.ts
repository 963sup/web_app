import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { enterprise } from '../application/enterprise-enterprise.commands'

export type EnterpriseWorkspaceInput = {
  enterprise?: string
  action?: string
  name?: string
  org?: string
  team?: string
  target?: string
  id?: string
}

export async function handleEnterpriseWorkspace(
  deps: {
    enterprises: Parameters<typeof enterprise>[0]
    access: OrganizationAccess
    eligible: Parameters<typeof enterprise>[4]
    directory: UserDirectoryPort
  },
  actor: string,
  input: EnterpriseWorkspaceInput,
) {
  const { enterprises, access, eligible, directory } = deps
  const action = typeof input.action === 'string' ? input.action : ''
  const target =
    action === 'add' || action === 'drop' || action === 'addOwner' || action === 'removeOwner'
      ? await directory.resolveUserTarget(input.target)
      : input.target
  const result = await enterprise(
    enterprises,
    access,
    actor,
    {
      enterprise: input.enterprise,
      action,
      name: input.name,
      org: input.org,
      team: input.team,
      target,
      id: input.id,
    },
    eligible,
  )
  if (action === 'roster' && Array.isArray(result)) {
    return Promise.all(
      (result as Array<{ org: string; user: string }>).map(async (row) => ({
        ...row,
        label: await directory.displayUser(row.user),
      })),
    )
  }
  if (
    action === 'details' &&
    typeof result === 'object' &&
    'admin' in result &&
    'owners' in result &&
    result.admin === true &&
    Array.isArray(result.owners)
  ) {
    const owners = await Promise.all(
      result.owners.map(async (user) => ({
        user,
        label: await directory.displayUser(user),
      })),
    )
    return { ...result, owners }
  }
  return result
}
