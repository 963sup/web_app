import { canonicalSlug } from '../../../shared/primitives/values'

export type EnterpriseId = string & { readonly enterprise: unique symbol }
export function slug(value: string): EnterpriseId {
  return canonicalSlug(value) as EnterpriseId
}
export type EnterpriseTeamId = string & { readonly enterpriseTeam: unique symbol }
export function teamId(value: string): EnterpriseTeamId {
  return canonicalSlug(value) as EnterpriseTeamId
}
export type Enterprise = { slug: EnterpriseId; name: string; owner: string }
export type OrganizationAffiliation = {
  org: string
  enterprise: string
  id: string
  requester: string
  active: boolean
}
export type EnterpriseTeamMembership = {
  org: string
  team: string
  user: string
  link: string
  membership: string
}
export function approve(
  link: OrganizationAffiliation,
  id: string,
  admin: boolean,
  requesterOwns: boolean,
): OrganizationAffiliation {
  if (!admin || !requesterOwns || link.active || link.id !== id) throw Error('Denied')
  return { ...link, active: true }
}
export function validSeat(
  seat: Pick<EnterpriseTeamMembership, 'link' | 'membership'>,
  link: string,
  membership: string | null,
) {
  return seat.link === link && seat.membership === membership
}
