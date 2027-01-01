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
    async peers(organizations) {
      const links = await Promise.all(organizations.map((org) => repo.link(org)))
      const groups = new Set(links.flatMap((link) => (link?.active ? [link.enterprise] : [])))
      const related = await Promise.all([...groups].map((group) => repo.links(group)))
      return related
        .flat()
        .filter((link) => link.active)
        .map((link) => link.org)
    },
    async resolve(org, actor) {
      const link = await repo.link(org)
      if (!link?.active) return null
      const group = await repo.get(link.enterprise)
      if (!group) throw Error('Denied')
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
        policy: normalizeEnterprisePolicy(group.policy),
      }
    },
    async team(org, name) {
      const link = await repo.link(org)
      const team = teamId(name)
      return link?.active && (await repo.team(link.enterprise, team)) ? team : null
    },
  }
}

function hasActiveEnterpriseMembership(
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

export async function requesterOwns(
  access: OrganizationAccess,
  eligible: (id: string) => Promise<boolean>,
  link: { org: string; requester: string; membership?: string },
) {
  return (
    !!link.membership &&
    (await access.membership(link.org, link.requester)) === link.membership &&
    (await access.role(link.org, link.requester)) === 'owner' &&
    (await eligible(link.requester))
  )
}
export async function enterpriseDetails(
  repo: GroupStore,
  access: OrganizationAccess,
  actor: string,
  eligible: (id: string) => Promise<boolean>,
  raw?: string,
) {
  const key = slug(raw ?? '')
  const group = await repo.get(key)
  if (!group) throw Error('Denied')
  const admin = isEnterpriseOwner(group, actor)
  const [links, mine] = await Promise.all([repo.links(key), access.organizations(actor)])
  const insider = hasActiveEnterpriseMembership(links, mine)
  const visible = []
  for (const l of links) {
    const owner = admin || (mine.includes(l.org) && (await access.role(l.org, actor)) === 'owner')
    if (owner || (insider && l.active))
      visible.push({
        org: l.org,
        active: l.active,
        id: owner ? l.id : null,
        canApprove: admin && !l.active && (await requesterOwns(access, eligible, l)),
        canDetach: owner,
      })
  }
  if (!admin && !visible.length) throw Error('Denied')
  const policy = normalizeEnterprisePolicy(group.policy)
  return {
    detail: {
      name: group.name,
      admin,
      links: visible,
      teams: admin || insider ? await repo.teams(key) : [],
      owners: admin ? group.owners : [],
      policy,
    },
    internalLinks:
      insider && policy.allowInternalRepositories
        ? links.filter((l) => l.active).map(({ org, id }) => ({ org, id }))
        : [],
  }
}

export async function affiliatedTeams(repo: GroupStore, org: string) {
  const link = await repo.link(org)
  return link?.active ? repo.teams(link.enterprise) : []
}

export async function assertEnterpriseOwnerCoverage(
  enterprises: GroupStore,
  userId: string,
  eligible: (id: string) => Promise<boolean>,
) {
  for (const entSlug of await enterprises.owned(userId)) {
    const group = await enterprises.get(entSlug)
    if (!group) continue
    let otherActive = false
    for (const owner of group.owners) {
      if (owner !== userId && (await eligible(owner))) {
        otherActive = true
        break
      }
    }
    if (!otherActive) throw Error('Last active owner')
  }
}
