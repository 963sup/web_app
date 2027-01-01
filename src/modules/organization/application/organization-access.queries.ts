import { canManageOrganization, organizationAuthority } from '../../authorization/policy'
import { login, teamSlug } from '../domain/organization-login.value-objects'

import type { Registry } from '../domain/organization-organization.repositories'
import type { MembershipReader } from '../../membership/contracts'

export async function teamAuthority(
  repo: Registry,
  access: MembershipReader,
  org: string,
  team: string,
  actor: string,
) {
  const { role, canAdmin: isOwner } = await organizationAuthority(access, org, actor)
  if (!role) throw Error('Denied')
  const direct = isOwner ? undefined : await repo.teams(org).direct(team, actor)
  return {
    canManage: repo.permits(role, direct?.role, 'add'),
    canDelete: async (empty: boolean) =>
      empty &&
      !(await repo.teams(org).find(team))?.staffing &&
      repo.permits(role, direct?.role, 'delete') &&
      !(await repo.teams(org).hasChildren(team)),
    memberActions(this: void, previous: 'member' | 'maintainer') {
      const op: 'promote' | 'demote' = previous === 'maintainer' ? 'demote' : 'promote'
      return {
        canDrop: repo.permits(role, direct?.role, 'drop', previous),
        roleAction: repo.permits(role, direct?.role, op, previous) ? op : null,
      }
    },
  }
}

export async function requireManagedOrganization(
  repo: Registry,
  access: MembershipReader,
  actor: string,
  raw: string,
  rawTeam?: string,
) {
  const org = login(raw)
  if (!(await repo.load(org))) throw Error('Not found')
  if (rawTeam === undefined) {
    if (!(await canManageOrganization(access, org, actor))) throw Error('ADMIN_REQUIRED')
    return { org }
  }
  const team = teamSlug(rawTeam)
  if (!(await repo.teams(org).find(team))) throw Error('Not found')
  if (!(await teamAuthority(repo, access, org, team, actor)).canManage)
    throw Error('ADMIN_REQUIRED')
  return { org, team }
}

export async function teamNames(repo: Registry, org: string) {
  return (await repo.teams(org).all()).map((t) => t.team)
}
