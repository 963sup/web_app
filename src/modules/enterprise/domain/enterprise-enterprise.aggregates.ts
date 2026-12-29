import { canonicalSlug } from '../../../shared/primitives/values'

export type EnterpriseId = string & { readonly enterprise: unique symbol }
export function slug(value: string): EnterpriseId {
  return canonicalSlug(value) as EnterpriseId
}
export type EnterpriseTeamId = string & { readonly enterpriseTeam: unique symbol }
export function teamId(value: string): EnterpriseTeamId {
  return canonicalSlug(value) as EnterpriseTeamId
}
export type Enterprise = { slug: EnterpriseId; name: string; owners: ReadonlyArray<string> }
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
export function isEnterpriseOwner(group: Pick<Enterprise, 'owners'>, actor: string): boolean {
  return group.owners.includes(actor)
}
export function addEnterpriseOwner(
  owners: ReadonlyArray<string>,
  target: string,
): ReadonlyArray<string> {
  if (owners.includes(target)) throw Error('Already owner')
  return [...owners, target]
}
export function removeEnterpriseOwner(
  owners: ReadonlyArray<string>,
  target: string,
): ReadonlyArray<string> {
  if (!owners.includes(target) || owners.length <= 1) throw Error('Last owner')
  return owners.filter((owner) => owner !== target)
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
