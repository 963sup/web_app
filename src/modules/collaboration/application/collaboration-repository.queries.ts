import { decodeSubject, encodeSubject } from '../domain/collaboration-grant-subject.value-objects'
import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import type {
  AnyRepositoryAccess,
  RepositoryAssigneeEligibility,
} from '../ports/collaboration-repository-access.ports'
import { repositoryName } from '../domain/collaboration-repository-name.value-objects'
import { repositoryOwner } from '../domain/collaboration-owner.value-objects'
import { internalRead, permission } from '../domain/collaboration-repository.aggregates'
import type { Catalog } from '../domain/collaboration-repository.repositories'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'

type BasePermission = 'none' | 'read' | 'write'
const defaultPolicy = {
  allowInternalRepositories: true,
  allowOutsideCollaborators: true,
  maxBasePermission: 'write' as BasePermission,
}
const permRank: Readonly<Record<BasePermission, number>> = { none: 0, read: 1, write: 2 }
function capPermission(base: BasePermission, max: BasePermission): BasePermission {
  return permRank[base] <= permRank[max] ? base : max
}

export async function authority(
  access: OrganizationAccess,
  actor: string,
  enterprise: EnterpriseScope,
  owner: ReturnType<typeof repositoryOwner>,
) {
  const { kind, scope } = owner
  const organization = kind === 'organization'
  const role = organization ? await access.role(scope, actor) : null
  const admin = organization ? role === 'owner' : scope === actor
  const subjects = new Set([encodeSubject({ kind: 'user', account: actor })])
  if (role === 'member')
    for (const team of await access.teams(scope, actor))
      subjects.add(encodeSubject({ kind: 'team', org: scope, team }))
  const affiliation = organization ? await enterprise.resolve(scope, actor) : null
  const policy = affiliation?.policy ?? defaultPolicy
  const rawBase: BasePermission =
    organization && access.basePermission ? await access.basePermission(scope) : 'none'
  const basePermission: BasePermission = affiliation
    ? capPermission(rawBase, policy.maxBasePermission)
    : rawBase
  if (affiliation?.member)
    for (const team of affiliation.teams)
      subjects.add(encodeSubject({ kind: 'enterprise', affiliation: affiliation.link, team }))
  return {
    admin,
    subjects,
    member: Boolean(role),
    organization,
    link: affiliation?.link,
    insider: affiliation?.member ?? false,
    basePermission,
    policy,
  }
}
export async function view(
  repo: Catalog,
  owner: string,
  name: string,
  rights: Awaited<ReturnType<typeof authority>>,
) {
  const record = await repo.load(owner, name)
  if (!record) throw Error('Denied')
  const internal =
    record.visibility.kind === 'internal' ? record.visibility.affiliationId : undefined
  const paths = rights.admin ? [] : await repo.matching(owner, name, [...rights.subjects])
  const levels = paths.map((g) => g.level)
  if (rights.member && rights.basePermission !== 'none') levels.push(rights.basePermission)
  if (internalRead(internal, rights.link, rights.insider, rights.policy.allowInternalRepositories))
    levels.push('read')
  const level = permission(rights.admin, levels)
  if (!level) throw Error('Denied')
  const direct = paths.some((g) => decodeSubject(g.subject).kind === 'user')
  const relationship = rights.admin
    ? 'owner'
    : direct
      ? rights.organization && !rights.member
        ? 'outside'
        : 'collaborator'
      : paths.length > 0
        ? 'team'
        : rights.member && rights.basePermission !== 'none'
          ? 'member'
          : 'internal'
  return {
    owner,
    name,
    description: record.description,
    repositoryId: record.repositoryId,
    permission: level,
    relationship,
    affiliated: Boolean(rights.link),
    archived: Boolean(record.archived),
    visibility: internalRead(internal, rights.link, true, rights.policy.allowInternalRepositories)
      ? 'internal'
      : 'private',
    allowInternalRepositories: rights.policy.allowInternalRepositories,
    allowOutsideCollaborators: rights.policy.allowOutsideCollaborators,
  } as const
}
export async function directory(
  repo: Catalog,
  owner: string,
  rights: Awaited<ReturnType<typeof authority>>,
) {
  if (rights.admin)
    return (await repo.owned(owner)).map((r) => ({ owner, name: r.name, permission: 'admin' }))
  const levels = new Map<string, Array<'read' | 'write'>>()
  if (rights.member && rights.basePermission !== 'none')
    for (const record of await repo.owned(owner)) levels.set(record.name, [rights.basePermission])
  if (rights.link && rights.insider && rights.policy.allowInternalRepositories)
    for (const record of await repo.internal(rights.link))
      if (record.owner === owner)
        levels.set(record.name, [...(levels.get(record.name) ?? []), 'read'])
  for (const subject of rights.subjects) {
    for (const g of await repo.assigned(subject, owner)) {
      levels.set(g.name, [...(levels.get(g.name) ?? []), g.level])
    }
  }
  return [...levels].map(([name, paths]) => ({ owner, name, permission: permission(false, paths) }))
}

export function anyRepositoryAccess(
  repo: Catalog,
  access: OrganizationAccess,
  actor: string,
  enterprise: EnterpriseScope,
): AnyRepositoryAccess {
  return async (kind, ownerId, name) => {
    const owner = repositoryOwner(kind, kind === 'organization' ? access.scope(ownerId) : ownerId)
    const rights = await authority(access, actor, enterprise, owner)
    const result = await view(repo, owner.key, repositoryName(name), rights)
    return {
      repositoryId: result.repositoryId,
      owner: result.owner,
      name: result.name,
      permission: result.permission,
      archived: result.archived,
    }
  }
}

export function repositoryAssigneeEligibility(
  repo: Catalog,
  access: OrganizationAccess,
  enterprise: EnterpriseScope,
  eligibleAccount: (accountId: string) => Promise<boolean>,
): RepositoryAssigneeEligibility {
  return async (kind, ownerId, name, targetAccountId) => {
    try {
      if (!(await eligibleAccount(targetAccountId))) return false
      const owner = repositoryOwner(kind, kind === 'organization' ? access.scope(ownerId) : ownerId)
      const rights = await authority(access, targetAccountId, enterprise, owner)
      await view(repo, owner.key, repositoryName(name), rights)
      return true
    } catch {
      return false
    }
  }
}

export async function hasRepositoryAccess(
  access: AnyRepositoryAccess,
  kind: Parameters<AnyRepositoryAccess>[0],
  ownerId: string,
  name: string,
  admin = false,
) {
  try {
    const detail = await access(kind, ownerId, name)
    return !admin || detail.permission === 'admin'
  } catch {
    return false
  }
}
