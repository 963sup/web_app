import type { Requests } from '../../../shared/primitives/schema'
import type { organizationApi } from '../application/organization-api.dtos'
import type { TeamView } from '../application/organization-workspace.dtos'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../ports/organization-access.ports'
import { teamAuthority } from '../application/organization-access.queries'
import { govern } from '../application/organization-govern.commands'

type OrganizationTeamWorkspaceInput = Extract<Requests<typeof organizationApi>, { op: 'team' }>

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
  const roster = (await govern(
    organizations,
    actor,
    { op: 'team', org: input.org, team: input.team, action: 'roster' },
    eligible,
  )) as Array<{ team: string; userId: string; role: 'member' | 'maintainer' }>
  const orgScope = access.scope(input.org)
  const { canDelete, memberActions, canManage } = await teamAuthority(
    organizations,
    access,
    orgScope,
    input.team,
    actor,
  )
  return {
    canDelete: await canDelete(!roster.length),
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
        ...memberActions(m.role),
        label: await directory.displayUser(m.userId),
      })),
    ),
  } satisfies TeamView
}
