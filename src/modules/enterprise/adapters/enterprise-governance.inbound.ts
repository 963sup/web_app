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
    organizationMembers: (org: string) => Promise<Array<string>>
  },
  actor: string,
  input: EnterpriseInput,
) {
  if (input.action === 'affiliationCandidates') {
    const orgs = await deps.access.organizations(actor)
    return (
      await Promise.all(
        orgs.map(async (org) =>
          (await deps.access.role(org, actor)) === 'owner' && !(await deps.enterprises.link(org))
            ? org
            : null,
        ),
      )
    ).filter((org) => org !== null)
  }
  if (input.action === 'teamCandidates') {
    const key = input.enterprise ?? ''
    const org = deps.access.scope(input.org ?? '')
    const group = await deps.enterprises.get(key)
    const link = await deps.enterprises.link(org)
    if (
      !group ||
      group.owner !== actor ||
      !link?.active ||
      link.enterprise !== key ||
      !(await deps.enterprises.team(key, input.team ?? ''))
    )
      throw Error('Denied')
    const roster = (await enterprise(
      deps.enterprises,
      deps.access,
      actor,
      { ...input, action: 'roster' },
      deps.eligible,
    )) as Array<{ user: string; org: string }>
    const members = await deps.organizationMembers(org)
    return (
      await Promise.all(
        members.map(async (user) => {
          if (
            roster.some((seat) => seat.user === user) ||
            !(await deps.eligible(user)) ||
            !(await deps.access.membership(org, user))
          )
            return null
          return { user, label: await deps.directory.displayUser(user) }
        }),
      )
    ).filter((member) => member !== null)
  }
  const target =
    input.action === 'add' || input.action === 'drop'
      ? await resolveOptionalHandle(deps.directory, input.target)
      : input.target
  return enterprise(deps.enterprises, deps.access, actor, { ...input, target }, deps.eligible)
}
