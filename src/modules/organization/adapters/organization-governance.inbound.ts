import type { UserDirectoryPort } from '../../identity/contracts'
import { createOrganization, govern } from '../application/organization-govern.commands'
import type { Input as OrganizationGovernanceInput } from '../application/organization-govern.commands'

export async function handleOrganizationGovernance(
  deps: NonNullable<Parameters<typeof govern>[4]> & {
    organizations: Parameters<typeof govern>[0]
    reserve: Parameters<typeof createOrganization>[1]
    eligible: Parameters<typeof govern>[3]
    directory: UserDirectoryPort
  },
  actor: string,
  input: OrganizationGovernanceInput,
) {
  if (input.op === 'create')
    return createOrganization(deps.organizations, deps.reserve, actor, input)
  const { op, target } = input
  if (op !== 'discussionSource' && typeof target === 'string' && target.trim().startsWith('@')) {
    input = { ...input, target: await deps.directory.resolveUserTarget(target) }
  }
  const data = await govern(deps.organizations, actor, input, deps.eligible, deps)
  if (op === 'roleSettings') {
    if (!('members' in data)) throw Error('Denied')
    return {
      ...data,
      members: await Promise.all(
        data.members.map(async (user) => ({
          id: user,
          label: await deps.directory.displayUser(user),
        })),
      ),
    }
  }
  if ((op === 'members' || op === 'sent') && Array.isArray(data)) {
    const key = op === 'members' ? 'userId' : 'target'
    return Promise.all(
      (data as Array<Record<string, unknown>>).map(async (row) => {
        const id = row[key]
        if (typeof id !== 'string') throw Error('Invalid member')
        return { ...row, label: await deps.directory.displayUser(id) }
      }),
    )
  }
  return data
}
