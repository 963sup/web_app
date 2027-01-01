import { DEFAULT_ENTERPRISE_POLICY } from '../../authorization/policy'
import type { BasePermissionLevel, EnterprisePolicy } from '../../membership/contracts'
import { canonicalSlug } from '../../../shared/primitives/values'

export type EnterpriseId = string & { readonly enterprise: unique symbol }
export function slug(value: string): EnterpriseId {
  return canonicalSlug(value) as EnterpriseId
}
export type EnterpriseTeamId = string & { readonly enterpriseTeam: unique symbol }
export function teamId(value: string): EnterpriseTeamId {
  return canonicalSlug(value) as EnterpriseTeamId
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
  membership?: string
  active: boolean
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

export async function removableOwners(
  owners: ReadonlyArray<string>,
  eligible: (id: string) => Promise<boolean>,
) {
  const active = new Set(
    (await Promise.all(owners.map(async (id) => ((await eligible(id)) ? id : null)))).filter(
      (id) => id !== null,
    ),
  )
  return new Set(owners.filter((id) => active.size > Number(active.has(id))))
}
