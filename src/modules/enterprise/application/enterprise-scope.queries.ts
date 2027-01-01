import {
  canManageOrganization,
  isEnterpriseOwner,
  organizationAuthority,
} from '../../authorization/policy'
import {
  activeAffiliation,
  hasActiveEnterpriseMembership,
  liveEnterpriseTeam,
} from '../../membership/policy'
import type { EnterpriseScope, MembershipReader } from '../../membership/contracts'
import {
  normalizeEnterprisePolicy,
  removableOwners,
  slug,
  teamId,
} from '../domain/enterprise-enterprise.aggregates'
import type { GroupStore } from '../domain/enterprise-enterprise.repositories'

export async function affiliations(repo: GroupStore, access: MembershipReader, user: string) {
  const orgs = await access.organizations(user)
  return Promise.all(orgs.map((org) => repo.link(org)))
}
export function scopeQuery(repo: GroupStore, access: MembershipReader): EnterpriseScope {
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
        (await organizationAuthority(access, org, actor)).canRead ||
        (await affiliations(repo, access, actor)).some((l) => activeAffiliation(l, link.enterprise))
      const teams: Array<string> = []
      if (member)
        for (const seat of await repo.seats(link.enterprise, 'user', actor)) {
          if (await liveEnterpriseTeam(repo, access, link.enterprise, seat)) teams.push(seat.team)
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

export async function canReadEnterprise(
  repo: GroupStore,
  access: MembershipReader,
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
  access: MembershipReader,
  eligible: (id: string) => Promise<boolean>,
  link: { org: string; requester: string; membership?: string },
) {
  return (
    !!link.membership &&
    (await access.membership(link.org, link.requester)) === link.membership &&
    (await canManageOrganization(access, link.org, link.requester)) &&
    (await eligible(link.requester))
  )
}
export async function enterpriseDetails(
  repo: GroupStore,
  access: MembershipReader,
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
    const owner =
      admin || (mine.includes(l.org) && (await canManageOrganization(access, l.org, actor)))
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
    removable: admin ? await removableOwners(group.owners, eligible) : new Set<string>(),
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
    if (!(await removableOwners(group.owners, eligible)).has(userId))
      throw Error('Last active owner')
  }
}
