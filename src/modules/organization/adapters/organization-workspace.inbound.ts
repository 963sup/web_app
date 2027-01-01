import { organizationUsers } from '../../membership/policy'
import { canonicalSlug } from '../../../shared/primitives/values'
import type { UserDirectoryPort } from '../../identity/contracts'
import type { Requests } from '../../../shared/primitives/schema'
import type { TeamView, teamApi } from '../../team/contracts'
import type { MembershipReader } from '../../membership/contracts'
import { teamAuthority } from '../application/organization-access.queries'

type OrganizationTeamWorkspaceInput = Extract<Requests<typeof teamApi>, { op: 'team' }>

export async function handleOrganizationTeamWorkspace(
  deps: {
    organizations: Parameters<typeof teamAuthority>[0]
    access: MembershipReader
    eligible: (user: string) => Promise<boolean>
    directory: UserDirectoryPort
  },
  actor: string,
  input: OrganizationTeamWorkspaceInput,
) {
  const { organizations, access, eligible, directory } = deps
  const org = access.scope(input.org)
  const team = canonicalSlug(input.team)
  const { canDelete, memberActions, canManage } = await teamAuthority(
    organizations,
    access,
    org,
    team,
    actor,
  )
  const store = organizations.teams(org)
  const roster = []
  let cursor = ''
  do {
    const page = await store.roster(team, cursor)
    roster.push(...page)
    cursor = page.length === 25 ? page[page.length - 1].userId : ''
  } while (cursor)
  const candidates = []
  if (canManage) {
    const assigned = new Set(roster.map((m) => m.userId))
    for (const userId of await organizationUsers(organizations, org)) {
      if (!assigned.has(userId) && (await eligible(userId)))
        candidates.push({ userId, label: await directory.displayUser(userId) })
    }
  }
  return {
    canDelete: await canDelete(!roster.length),
    canManage,
    candidates,
    roster: await Promise.all(
      roster.map(async (m) => ({
        ...m,
        ...memberActions(m.role),
        label: await directory.displayUser(m.userId),
      })),
    ),
  } satisfies TeamView
}
