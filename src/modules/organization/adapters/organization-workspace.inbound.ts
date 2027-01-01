import type { UserDirectoryPort } from '../../identity/contracts'
import type { Requests } from '../../../shared/primitives/schema'
import type { TeamView, teamApi } from '../../team/contracts'
import type { OrganizationAccess } from '../ports/organization-access.ports'
import { teamAuthority } from '../application/organization-access.queries'
import { govern } from '../application/organization-govern.commands'

type OrganizationTeamWorkspaceInput = Extract<Requests<typeof teamApi>, { op: 'team' }>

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
  const roster: Array<{ team: string; userId: string; role: 'member' | 'maintainer' }> = []
  let cursor = ''
  do {
    const page = (await govern(
      organizations,
      actor,
      { op: 'team', org: input.org, team: input.team, action: 'roster', cursor },
      eligible,
    )) as typeof roster
    roster.push(...page)
    cursor = page.length === 25 ? page[page.length - 1].userId : ''
  } while (cursor)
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
