import { canonicalSlug, invariant, uuidV4 } from '../../../shared/primitives/values'
import { normalizeEnterprisePolicy, slug, teamId } from '../domain/enterprise-enterprise.aggregates'

type Row = Record<string, unknown>
export function enterpriseRecord(id: string, r: Row) {
  invariant(r.slug === id)
  const enterprise = slug(id)
  invariant(
    enterprise === id &&
      Array.isArray(r.owners) &&
      r.owners.length > 0 &&
      r.owners.every((owner) => typeof owner === 'string') &&
      typeof r.name === 'string' &&
      r.name.trim() === r.name &&
      r.name.length > 0 &&
      r.name.length <= 100,
  )
  const owners = r.owners.map((owner) => uuidV4(owner))
  invariant(new Set(owners).size === owners.length)
  return { slug: enterprise, name: r.name, owners, policy: normalizeEnterprisePolicy(r.policy) }
}
export function affiliation(id: string, r: Row) {
  invariant(id === r.org && canonicalSlug(id) === id && typeof r.enterprise === 'string')
  const enterprise = slug(r.enterprise)
  invariant(
    enterprise === r.enterprise &&
      typeof r.active === 'boolean' &&
      typeof r.id === 'string' &&
      typeof r.requester === 'string',
  )
  return {
    org: id,
    enterprise,
    active: r.active,
    id: uuidV4(r.id),
    requester: uuidV4(r.requester),
    ...(typeof r.membership === 'string' ? { membership: uuidV4(r.membership) } : {}),
  }
}
export function teamRecord(id: string, r: Row) {
  invariant(id === r.team)
  const team = teamId(id)
  invariant(team === id)
  return team
}
export function teamMembership(id: string, r: Row) {
  const { team, user, link, membership, org } = r
  invariant(typeof team === 'string')
  const normalizedTeam = teamId(team)
  invariant(
    normalizedTeam === team &&
      typeof user === 'string' &&
      id === team + '_' + uuidV4(user) &&
      typeof org === 'string' &&
      canonicalSlug(org) === org &&
      typeof link === 'string' &&
      typeof membership === 'string',
  )
  return {
    team: normalizedTeam,
    org,
    user,
    link: uuidV4(link),
    membership: uuidV4(membership),
  }
}
