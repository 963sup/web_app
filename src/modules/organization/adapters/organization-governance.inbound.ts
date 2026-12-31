import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../ports/organization-access.ports'
import { createOrganization, govern } from '../application/organization-govern.commands'
import type { Input as OrganizationGovernanceInput } from '../application/organization-govern.commands'

async function resolveOptionalHandle(directory: UserDirectoryPort, raw?: string) {
  if (typeof raw !== 'string') return raw
  return raw.trim().startsWith('@') ? directory.resolveUserTarget(raw) : raw
}

export async function handleOrganizationGovernance(
  deps: {
    organizations: Parameters<typeof govern>[0]
    reserve: Parameters<typeof createOrganization>[1]
    access: OrganizationAccess
    eligible: Parameters<typeof govern>[3]
    directory: UserDirectoryPort
    discussionSource?: Parameters<typeof govern>[4]
    prepareCleanup?: (org: string, kind: 'user' | 'team', target: string) => Promise<() => void>
  },
  actor: string,
  input: OrganizationGovernanceInput,
) {
  if (input.op === 'create')
    return createOrganization(deps.organizations, deps.reserve, actor, input)
  if (input.op === 'roleSettings') {
    const data = await govern(deps.organizations, actor, input, deps.eligible)
    if (!('members' in data) || !data.members) throw Error('Denied')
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
  if (input.op === 'team' && input.action === 'candidates') {
    const candidates = (await govern(deps.organizations, actor, input, deps.eligible)) as Array<{
      userId: string
    }>
    return Promise.all(
      candidates.map(async (member) => ({
        ...member,
        label: await deps.directory.displayUser(member.userId),
      })),
    )
  }
  if (input.op === 'discussionSource')
    return govern(deps.organizations, actor, input, deps.eligible, deps.discussionSource)
  const target = await resolveOptionalHandle(deps.directory, input.target)
  const resolvedInput = target === input.target ? input : { ...input, target }
  if (
    deps.prepareCleanup &&
    (resolvedInput.op === 'remove' ||
      (resolvedInput.op === 'team' && resolvedInput.action === 'delete'))
  ) {
    const org = deps.access.scope(resolvedInput.org ?? '')
    if ((await deps.access.role(org, actor)) !== 'owner') throw Error('Denied')
    const cleanup =
      resolvedInput.op === 'remove'
        ? await deps.prepareCleanup(org, 'user', resolvedInput.target ?? '')
        : await deps.prepareCleanup(org, 'team', deps.access.scope(resolvedInput.team ?? ''))
    const result = await govern(deps.organizations, actor, resolvedInput, deps.eligible)
    cleanup()
    return result
  }
  const result = await govern(deps.organizations, actor, resolvedInput, deps.eligible)
  if (resolvedInput.op === 'members' && Array.isArray(result)) {
    return Promise.all(
      (result as Array<{ userId: string }>).map(async (row) => ({
        ...row,
        label: await deps.directory.displayUser(row.userId),
      })),
    )
  }
  if (resolvedInput.op === 'sent' && Array.isArray(result)) {
    return Promise.all(
      (result as Array<{ target: string }>).map(async (row) => ({
        ...row,
        label: await deps.directory.displayUser(row.target),
      })),
    )
  }
  return result
}
