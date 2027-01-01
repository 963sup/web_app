import type { BasePermission } from '../../../shared/kernel/repository-permission'
import type { EnterpriseScope, MembershipReader } from '../../membership/contracts'
import { decodeSubject, encodeSubject } from './authorization-grant.value-objects'
import {
  capabilities,
  permission as displayPermission,
  grantLevels,
  internalRead,
} from './authorization-repository-permission.policies'
import type { Level } from './authorization-repository-permission.policies'

export async function requireOwner(access: MembershipReader, org: string, actor: string) {
  if (!(await canManageOrganization(access, org, actor))) throw Error('Denied')
}
export type { BasePermission } from '../../../shared/kernel/repository-permission'
export const DEFAULT_ENTERPRISE_POLICY = Object.freeze({
  allowInternalRepositories: true,
  allowOutsideCollaborators: true,
  maxBasePermission: 'write',
})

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
  const { role, canAdmin: admin } = await accountAuthority(access, owner, actor)
  const affiliation = organization ? await enterprise.resolve(scope, actor) : null
  const policy = affiliation?.policy ?? DEFAULT_ENTERPRISE_POLICY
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
  const rawBase = settings?.basePermission ?? 'none'
  if (affiliation?.member)
    for (const team of affiliation.teams)
      subjects.add(encodeSubject({ kind: 'enterprise', affiliation: affiliation.link, team }))
  return {
    admin,
    readIssues: settings?.readIssues === true,
    limits: settings?.limits ?? [],
    assignments,
    sources,
    subjects,
    member: Boolean(role),
    organization,
    link: affiliation?.link,
    insider: affiliation?.member ?? false,
    basePermission: capPermission(rawBase, policy.maxBasePermission),
    policy,
  }
}
export function evaluate(
  record: {
    archived?: boolean
    visibility: { kind: 'private' } | { kind: 'internal'; affiliationId: string }
  },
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
  const abilities = capabilities(levels)
  const permitted = (key: string) =>
    !record.archived && abilities.admin && (rights.admin || rights.limits.includes(key))
  return {
    controls: {
      transfer: permitted('transfer'),
      visibility: rights.organization && permitted('visibility'),
      outside: permitted('outside') && rights.policy.allowOutsideCollaborators,
      delete: permitted('delete'),
      actions: permitted('actions'),
    },
    internal,
    internalAllowed,
    level: displayPermission(rights.admin, levels),
    abilities: { ...abilities, createIssue: abilities.triage || rights.readIssues },
  }
}

export async function canManageOrganization(access: MembershipReader, org: string, actor: string) {
  return (await organizationAuthority(access, org, actor)).canAdmin
}

export async function organizationAuthority(access: MembershipReader, org: string, actor: string) {
  const role = await access.role(access.scope(org), actor)
  return { role, canRead: !!role, canAdmin: isOwner(role) }
}

export function isEnterpriseOwner(
  group: { owners: ReadonlyArray<string> },
  actor: string,
): boolean {
  return group.owners.includes(actor)
}

type OrganizationRole = 'member' | 'owner'
type TeamAccess = 'member' | 'maintainer' | 'inherited'
export function isOwner(role: OrganizationRole | null) {
  return role === 'owner'
}
export function permits(
  actor: OrganizationRole,
  role: TeamAccess | undefined,
  action: string,
  previous?: 'maintainer' | 'member',
) {
  return (
    isOwner(actor) ||
    (role === 'maintainer' && (action === 'add' || action === 'drop') && previous !== 'maintainer')
  )
}

export async function accountAuthority(access: MembershipReader, owner: Owner, actor: string) {
  if (owner.kind === 'organization') return organizationAuthority(access, owner.scope, actor)
  const self = owner.scope === actor
  return { canRead: self, canAdmin: self, role: null }
}
export async function canGrantAccount(
  access: MembershipReader,
  owner: Owner,
  target: string,
  outside: boolean,
) {
  const rights = await accountAuthority(access, owner, target)
  return !rights.canAdmin && (owner.kind === 'personal' || rights.canRead || outside)
}

type Owner = { kind: 'personal' | 'organization'; scope: string }
type Rights = Awaited<ReturnType<typeof authority>>
export async function retainsGrant(
  access: MembershipReader,
  owner: Owner,
  rights: Rights,
  grant: { subject: string; level: Level },
) {
  const subject = decodeSubject(grant.subject)
  if (grant.level === 'admin' || !grantLevels(owner.kind).includes(grant.level)) return false
  if (subject.kind === 'user')
    return canGrantAccount(access, owner, subject.account, rights.policy.allowOutsideCollaborators)
  return (
    subject.kind === 'enterprise' &&
    owner.kind === 'organization' &&
    subject.affiliation === rights.link
  )
}
export function repositoryActions(
  kind: Owner['kind'],
  rights: Rights,
  detail: Pick<ReturnType<typeof evaluate>, 'abilities' | 'controls'> & {
    archived: boolean
    affiliated: boolean
    allowInternalRepositories: boolean
    visibility: string
  },
) {
  const canManageAccess = detail.abilities.admin && !detail.archived
  const canGrantTeam = canManageAccess && kind === 'organization'
  return {
    grantLevels: canManageAccess ? grantLevels(kind) : [],
    canGrantTeam,
    canGrantEnterpriseTeam: canGrantTeam && detail.affiliated,
    canTransfer: detail.controls.transfer,
    nextVisibility:
      detail.controls.visibility && detail.affiliated && detail.allowInternalRepositories
        ? detail.visibility === 'internal'
          ? 'private'
          : 'internal'
        : null,
    canManage: detail.abilities.admin || (!detail.archived && detail.abilities.maintain),
    canManageAccess,
    canConfigureLocation: kind === 'organization' && rights.admin && !detail.archived,
    archiveAction: detail.abilities.admin ? (detail.archived ? 'unarchive' : 'archive') : null,
    canWrite: !detail.archived && detail.abilities.maintain,
    canAdmin: detail.abilities.admin,
  } as const
}
