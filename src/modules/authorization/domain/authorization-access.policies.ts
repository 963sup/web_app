import type { MembershipReader } from '../../membership/contracts'
import type { EnterpriseScope } from '../../enterprise/contracts'
import { encodeSubject } from './authorization-grant.value-objects'
import {
  capabilities,
  permission as displayPermission,
  internalRead,
} from './authorization-repository-permission.policies'
import type { Level } from './authorization-repository-permission.policies'

export async function requireOwner(access: MembershipReader, org: string, actor: string) {
  if (!(await canManageOrganization(access, org, actor))) throw Error('Denied')
}
export type BasePermission = 'none' | 'read' | 'triage' | 'moderate' | 'write'
export const defaultPolicy = {
  allowInternalRepositories: true,
  allowOutsideCollaborators: true,
  maxBasePermission: 'write' as const,
}
export function capPermission(
  base: BasePermission,
  max: 'none' | 'read' | 'write',
): BasePermission {
  if (max === 'none' || base === 'none') return 'none'
  return max === 'read' ? 'read' : base
}
export async function authority(
  access: MembershipReader,
  actor: string,
  enterprise: EnterpriseScope,
  owner: { kind: 'organization' | 'personal'; scope: string },
) {
  const { scope } = owner
  const organization = owner.kind === 'organization'
  const role = organization ? await access.role(scope, actor) : null
  const admin = organization ? role === 'owner' : scope === actor
  const affiliation = organization ? await enterprise.resolve(scope, actor) : null
  const policy = affiliation?.policy ?? defaultPolicy
  const subjects = new Set<ReturnType<typeof encodeSubject>>()
  if (role || policy.allowOutsideCollaborators)
    subjects.add(encodeSubject({ kind: 'user', account: actor }))
  const settings = organization ? await access.settings?.(scope) : undefined
  const allocations = settings?.allocations ?? []
  const revision = role && allocations.length ? await access.membership(scope, actor) : null
  const teams = role === 'member' ? await access.teams(scope, actor) : []
  for (const team of teams) subjects.add(encodeSubject({ kind: 'team', org: scope, team }))
  const assignments = allocations.map(({ kind, target, role: level }) => ({ kind, target, level }))
  const sources = assignments.filter((grant, i) =>
    grant.kind === 'user'
      ? grant.target === actor && !!revision && allocations[i].membership === revision
      : teams.includes(grant.target),
  )
  const governance = {
    readIssues: settings?.readIssues === true,
    limits: settings?.limits ?? [],
    assignments,
    sources,
  }
  const rawBase = settings?.basePermission ?? 'none'
  const basePermission: BasePermission = affiliation
    ? capPermission(rawBase, policy.maxBasePermission)
    : rawBase
  if (affiliation?.member)
    for (const team of affiliation.teams)
      subjects.add(encodeSubject({ kind: 'enterprise', affiliation: affiliation.link, team }))
  return {
    admin,
    ...governance,
    subjects,
    member: Boolean(role),
    organization,
    link: affiliation?.link,
    insider: affiliation?.member ?? false,
    basePermission,
    policy,
  }
}
export function evaluate(
  record: { visibility: { kind: 'private' } | { kind: 'internal'; affiliationId: string } },
  rights: Awaited<ReturnType<typeof authority>>,
  grants: ReadonlyArray<Level>,
) {
  const levels = [...grants]
  const internal =
    record.visibility.kind === 'internal' ? record.visibility.affiliationId : undefined
  if (rights.member && rights.basePermission !== 'none') levels.push(rights.basePermission)
  const internalAllowed = internalRead(
    internal,
    rights.link,
    rights.insider,
    rights.policy.allowInternalRepositories,
  )
  if (internalAllowed) levels.push('read')
  levels.push(...rights.sources.map((s) => s.level))
  if (rights.admin) levels.push('admin')
  return {
    internal,
    internalAllowed,
    level: displayPermission(rights.admin, levels),
    abilities: capabilities(levels),
  }
}

export async function canManageOrganization(access: MembershipReader, org: string, actor: string) {
  return (await organizationAuthority(access, org, actor)).canAdmin
}

export async function organizationAuthority(access: MembershipReader, org: string, actor: string) {
  const role = await access.role(access.scope(org), actor)
  return { role, canRead: !!role, canAdmin: role === 'owner' }
}
