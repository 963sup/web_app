import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../ports/organization-access.ports'
import { directTeamRole } from '../application/organization-access.queries'
import { govern } from '../application/organization-govern.commands'

export type OrganizationTeamWorkspaceInput = {
  org?: string
  team?: string
  action?: string
  parent?: string
  target?: string
}

export async function handleOrganizationTeamWorkspace(
  deps: {
    organizations: Parameters<typeof govern>[0]
    access: OrganizationAccess
    eligible: Parameters<typeof govern>[3]
    directory: UserDirectoryPort
  },
  actor: string,
  input: OrganizationTeamWorkspaceInput,
) {
  const { organizations, access, eligible, directory } = deps
  const action = typeof input.action === 'string' ? input.action : ''
  if (action === 'view') {
    const roster = (await govern(
      organizations,
      actor,
      { op: 'team', org: input.org, team: input.team, action: 'roster' },
      eligible,
    )) as Array<{ team: string; userId: string; role: 'member' | 'maintainer' }>
    const orgScope = access.scope(input.org ?? '')
    const orgRole = await access.role(orgScope, actor)
    const direct = await directTeamRole(organizations, orgScope, input.team ?? '', actor)
    const isOwner = orgRole === 'owner'
    const canManage = isOwner || direct === 'maintainer'
    return {
      isOwner,
      canManage,
      candidates: canManage
        ? await Promise.all(
            (
              (await govern(
                organizations,
                actor,
                { op: 'team', org: input.org, team: input.team, action: 'candidates' },
                eligible,
              )) as Array<{ userId: string }>
            ).map(async (member) => ({
              ...member,
              label: await directory.displayUser(member.userId),
            })),
          )
        : [],
      roster: await Promise.all(
        roster.map(async (m) => ({
          ...m,
          label: await directory.displayUser(m.userId),
        })),
      ),
    }
  }
  const target =
    action === 'add' || action === 'drop' || action === 'promote' || action === 'demote'
      ? await directory.resolveUserTarget(input.target)
      : input.target
  return govern(
    organizations,
    actor,
    {
      op: 'team',
      org: input.org,
      team: input.team,
      action,
      parent: input.parent,
      target,
    },
    eligible,
  )
}
