import {
  isEnterpriseOwner,
  normalizeEnterprisePolicy,
  slug,
  teamId,
  validSeat,
} from '../domain/enterprise-enterprise.aggregates'
import type { EnterpriseTeamMembership } from '../domain/enterprise-enterprise.aggregates'
import type { GroupStore } from '../domain/enterprise-enterprise.repositories'
import type { EnterpriseScope } from '../ports/enterprise-scope.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'

export async function live(
  repo: GroupStore,
  access: OrganizationAccess,
  group: string,
  seat: EnterpriseTeamMembership,
) {
  const source = await repo.link(seat.org)
  return Boolean(
    source?.active &&
    source.enterprise === group &&
    validSeat(seat, source.id, await access.membership(seat.org, seat.user)),
  )
}
export async function affiliations(repo: GroupStore, access: OrganizationAccess, user: string) {
  const orgs = await access.organizations(user)
  return Promise.all(orgs.map((org) => repo.link(org)))
}
export function scopeQuery(repo: GroupStore, access: OrganizationAccess): EnterpriseScope {
  return {
    async resolve(org, actor) {
      const link = await repo.link(org)
      if (!link?.active) return null
      const group = await repo.get(link.enterprise)
      const member =
        Boolean(await access.role(org, actor)) ||
        (await affiliations(repo, access, actor)).some(
          (l) => l?.active && l.enterprise === link.enterprise,
        )
      const teams: Array<string> = []
      if (member)
        for (const seat of await repo.seats(link.enterprise, 'user', actor)) {
          if (await live(repo, access, link.enterprise, seat)) teams.push(seat.team)
        }
      return {
        link: link.id,
        member,
        teams,
        policy: normalizeEnterprisePolicy(group?.policy),
      }
    },
    async team(org, name) {
      const link = await repo.link(org)
      const team = teamId(name)
      return link?.active && (await repo.team(link.enterprise, team)) ? team : null
    },
  }
}

export function hasActiveEnterpriseMembership(
  links: ReadonlyArray<{ active: boolean; org: string }>,
  organizations: ReadonlyArray<string>,
) {
  return links.some((link) => link.active && organizations.includes(link.org))
}

export async function canReadEnterprise(
  repo: GroupStore,
  access: OrganizationAccess,
  actor: string,
  key: string,
) {
  const group = await repo.get(key)
  if (!group) return false
  if (isEnterpriseOwner(group, actor)) return true
  const mine = await access.organizations(actor)
  if (!mine.length) return false
  return hasActiveEnterpriseMembership(await repo.links(key), mine)
}

// Resource-owner checks for external entry points; group binding itself stays in Messaging.
export async function canManageEnterprise(
  repo: Pick<GroupStore, 'get'>,
  actor: string,
  key: string,
) {
  const group = await repo.get(key)
  return Boolean(group && isEnterpriseOwner(group, actor))
}

export async function requireManagedEnterprise(
  repo: Pick<GroupStore, 'get' | 'team'>,
  actor: string,
  raw: string,
  rawTeam?: string,
) {
  const key = slug(raw)
  const team = rawTeam === undefined ? undefined : teamId(rawTeam)
  const group = await repo.get(key)
  if (!group) throw Error('Not found')
  if (!isEnterpriseOwner(group, actor)) throw Error('ADMIN_REQUIRED')
  if (team !== undefined && !(await repo.team(key, team))) throw Error('Not found')
  return { key, team }
}
