import { teamId, validSeat } from '../domain/enterprise-enterprise.aggregates'
import type { EnterpriseTeamMembership } from '../domain/enterprise-enterprise.aggregates'
import type { GroupStore } from '../domain/enterprise-enterprise.repositories'
import type { EnterpriseScope } from '../contracts/scope.query.contract'
import type { OrganizationAccess } from '../../organization/contracts/access.query.contract'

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
      return { link: link.id, member, teams }
    },
    async team(org, name) {
      const link = await repo.link(org)
      const team = teamId(name)
      return link?.active && (await repo.team(link.enterprise, team)) ? team : null
    },
  }
}
