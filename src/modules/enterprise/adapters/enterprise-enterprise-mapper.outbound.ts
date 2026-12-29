import { canonicalSlug, invariant, uuidV4 } from '../../../shared/primitives/values'
import { normalizeEnterprisePolicy, slug, teamId } from '../domain/enterprise-enterprise.aggregates'

type Row = Record<string, unknown>
export function enterpriseRecord(id: string, r: Row) {
  invariant(
    r.slug === id &&
      slug(id) === id &&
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
  return { slug: slug(id), name: r.name, owners, policy: normalizeEnterprisePolicy(r.policy) }
}
export function affiliation(id: string, r: Row) {
  invariant(
    id === r.org &&
      canonicalSlug(id) === id &&
      typeof r.enterprise === 'string' &&
      slug(r.enterprise) === r.enterprise &&
      typeof r.active === 'boolean' &&
      typeof r.id === 'string' &&
      typeof r.requester === 'string',
  )
  return {
    org: id,
    enterprise: slug(r.enterprise),
    active: r.active,
    id: uuidV4(r.id),
    requester: uuidV4(r.requester),
  }
}
export function teamRecord(id: string, r: Row) {
  invariant(id === r.team && teamId(id) === id)
  return teamId(id)
}
export function teamMembership(id: string, r: Row) {
  const { team, user, link, membership, org } = r
  invariant(
    typeof team === 'string' &&
      teamId(team) === team &&
      typeof user === 'string' &&
      id === team + '_' + uuidV4(user) &&
      typeof org === 'string' &&
      canonicalSlug(org) === org &&
      typeof link === 'string' &&
      typeof membership === 'string',
  )
  return {
    team: teamId(team),
    org,
    user,
    link: uuidV4(link),
    membership: membership === 'original' ? membership : uuidV4(membership),
  }
}
