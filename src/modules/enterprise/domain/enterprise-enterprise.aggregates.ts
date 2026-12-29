import { canonicalSlug } from '../../../shared/primitives/values'

export type EnterpriseId = string & { readonly enterprise: unique symbol }
export function slug(value: string): EnterpriseId {
  return canonicalSlug(value) as EnterpriseId
}
export type EnterpriseTeamId = string & { readonly enterpriseTeam: unique symbol }
export function teamId(value: string): EnterpriseTeamId {
  return canonicalSlug(value) as EnterpriseTeamId
}
export type BasePermissionLevel = 'none' | 'read' | 'write'
export type EnterprisePolicy = Readonly<{
  allowInternalRepositories: boolean
  allowOutsideCollaborators: boolean
  maxBasePermission: BasePermissionLevel
}>
export const DEFAULT_ENTERPRISE_POLICY: EnterprisePolicy = Object.freeze({
  allowInternalRepositories: true,
  allowOutsideCollaborators: true,
  maxBasePermission: 'write',
})
const permissionRank: Readonly<Record<BasePermissionLevel, number>> = {
  none: 0,
  read: 1,
  write: 2,
}
export function isBasePermissionLevel(value: unknown): value is BasePermissionLevel {
  return value === 'none' || value === 'read' || value === 'write'
}
export function normalizeEnterprisePolicy(raw: unknown): EnterprisePolicy {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_ENTERPRISE_POLICY
  const record = raw as Record<string, unknown>
  return Object.freeze({
    allowInternalRepositories:
      typeof record.allowInternalRepositories === 'boolean'
        ? record.allowInternalRepositories
        : DEFAULT_ENTERPRISE_POLICY.allowInternalRepositories,
    allowOutsideCollaborators:
      typeof record.allowOutsideCollaborators === 'boolean'
        ? record.allowOutsideCollaborators
        : DEFAULT_ENTERPRISE_POLICY.allowOutsideCollaborators,
    maxBasePermission: isBasePermissionLevel(record.maxBasePermission)
      ? record.maxBasePermission
      : DEFAULT_ENTERPRISE_POLICY.maxBasePermission,
  })
}
export function capBasePermission(
  base: BasePermissionLevel,
  max: BasePermissionLevel,
): BasePermissionLevel {
  return permissionRank[base] <= permissionRank[max] ? base : max
}
export type Enterprise = {
  slug: EnterpriseId
  name: string
  owners: ReadonlyArray<string>
  policy?: EnterprisePolicy
}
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
/**
 * Plans an idempotent migration from legacy `{ owner: string }` enterprise records
 * to `{ owners: string[] }`. Returns `null` when the record is already migrated.
 */
export function planEnterpriseOwnersMigration(raw: Record<string, unknown>): Readonly<{
  next: ReadonlyArray<string>
  rollbackOwner: string
}> | null {
  if (Array.isArray(raw.owners) && raw.owners.length > 0) return null
  if (typeof raw.owner !== 'string' || !raw.owner.trim()) {
    throw Error('Unmigratable enterprise record')
  }
  return { next: [raw.owner], rollbackOwner: raw.owner }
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
