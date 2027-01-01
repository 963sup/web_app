import {
  authority,
  capPermission,
  capabilities,
  decodeSubject,
  defaultPolicy,
  encodeSubject,
  evaluate,
  internalRead,
} from '../../authorization/policy'
import type { BasePermission, Level } from '../../authorization/policy'
import type { EnterpriseScope } from '../../enterprise/contracts'
import type { MembershipReader } from '../../membership/contracts'
import type {
  AccessibleRepositories,
  AccessibleRepository,
  RepositoryAssigneeEligibility,
  RepositoryAuthorization,
} from '../../authorization/contracts'
import { repositoryName } from '../domain/collaboration-repository-name.value-objects'
import { repositoryOwner } from '../domain/collaboration-owner.value-objects'
import type { Repository } from '../domain/collaboration-repository.aggregates'
import type { Catalog } from '../domain/collaboration-repository.repositories'

export async function view(
  repo: Catalog,
  owner: string,
  name: string,
  rights: Awaited<ReturnType<typeof authority>>,
) {
  const record = await repo.load(owner, name)
  if (!record) throw Error('Denied')
  const paths =
    rights.admin || !rights.subjects.size
      ? []
      : await repo.matching(owner, name, [...rights.subjects])
  const { level, abilities, internal, internalAllowed } = evaluate(
    record,
    rights,
    paths.map((g) => g.level),
  )
  const permitted = (key: string) =>
    !record.archived && abilities.admin && (rights.admin || rights.limits.includes(key))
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
        : rights.member && (rights.basePermission !== 'none' || rights.sources.length)
          ? 'member'
          : 'internal'
  return {
    owner,
    name,
    description: record.description,
    repositoryId: record.repositoryId,
    permission: level,
    accessPaths: rights.admin
      ? [{ kind: 'owner', level: 'admin' }]
      : [
          ...paths.map((g) => ({ kind: decodeSubject(g.subject).kind, level: g.level })),
          ...rights.sources.map((s) => ({
            kind: s.kind === 'user' ? 'orgUser' : 'orgTeam',
            level: s.level,
          })),
          ...(rights.member && rights.basePermission !== 'none'
            ? [{ kind: 'base', level: rights.basePermission }]
            : []),
          ...(internalAllowed ? [{ kind: 'internal', level: 'read' }] : []),
        ],
    abilities: { ...abilities, createIssue: abilities.triage || rights.readIssues },
    revision: record.revision ?? 0,
    sources: rights.admin ? rights.assignments : abilities.admin ? rights.sources : [],
    base: abilities.admin ? rights.basePermission : undefined,
    approvalScope:
      owner + ':' + (record.ownershipRevision ?? 0) + (rights.link ? ':' + rights.link : ''),
    controls: {
      transfer: permitted('transfer'),
      visibility: rights.organization && permitted('visibility'),
      outside: permitted('outside') && rights.policy.allowOutsideCollaborators,
      delete: permitted('delete'),
      actions: permitted('actions'),
    },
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
async function directory(
  repo: Catalog,
  owner: string,
  rights: Awaited<ReturnType<typeof authority>>,
) {
  const all =
    rights.admin || rights.sources.length > 0 || (rights.member && rights.basePermission !== 'none')
  const records = new Map<string, Repository>()
  const paths = new Map<string, Array<Level>>()
  const candidates = all
    ? await repo.owned(owner)
    : rights.insider && rights.link && rights.policy.allowInternalRepositories
      ? await repo.internal(rights.link)
      : []
  for (const record of candidates) if (record.owner === owner) records.set(record.name, record)
  if (!rights.admin)
    for (const subject of rights.subjects) {
      for (const grant of await repo.assigned(subject, owner)) {
        if (grant.owner !== owner || grant.subject !== subject) continue
        paths.set(grant.name, [...(paths.get(grant.name) ?? []), grant.level])
      }
    }
  for (const name of paths.keys()) {
    if (records.has(name)) continue
    const record = await repo.load(owner, name)
    if (record) records.set(name, record)
  }
  return [...records.values()].flatMap((record) => {
    const { level, abilities } = evaluate(record, rights, paths.get(record.name) ?? [])
    return level ? [{ record, permission: level, abilities }] : []
  })
}

export function authorizeRepository(
  repo: Catalog,
  access: MembershipReader,
  actor: string,
  enterprise: EnterpriseScope,
): RepositoryAuthorization {
  return async (kind, ownerId, name) => {
    const owner = repositoryOwner(kind, kind === 'organization' ? access.scope(ownerId) : ownerId)
    const rights = await authority(access, actor, enterprise, owner)
    const result = await view(repo, owner.key, repositoryName(name), rights)
    return {
      repositoryId: result.repositoryId,
      owner: result.owner,
      name: result.name,
      permission: result.permission,
      abilities: result.abilities,
      approvalScope: result.approvalScope,
      canApproveActions: result.controls.actions,
      archived: result.archived,
    }
  }
}

// Resolve against the current owner and policy in the caller's transaction.
export function workflowApproval(
  catalog: Catalog,
  access: MembershipReader,
  enterprise: EnterpriseScope,
  eligible: (id: string) => Promise<boolean>,
  target: { kind: 'personal' | 'organization'; ownerId: string; name: string; repository: string },
) {
  return async (by: string, scope: string): Promise<RepositoryAuthorization | null> => {
    if (!(await eligible(by))) return null
    try {
      const { kind, ownerId, name, repository } = target
      const repo = await authorizeRepository(catalog, access, by, enterprise)(kind, ownerId, name)
      if (
        repo.repositoryId !== repository ||
        repo.approvalScope !== scope ||
        !repo.canApproveActions ||
        repo.archived
      )
        return null
      return (requestedKind, owner, requestedName) => {
        if (requestedKind !== kind || owner !== ownerId || requestedName !== name)
          return Promise.reject(Error('Denied'))
        return Promise.resolve({
          repositoryId: repo.repositoryId,
          owner: repo.owner,
          name: repo.name,
          permission: 'triage',
          abilities: { ...capabilities(['triage']), createIssue: true },
        })
      }
    } catch (error) {
      if (error instanceof Error && ['Denied', 'Not found'].includes(error.message)) return null
      throw error
    }
  }
}

export function repositoryAssigneeEligibility(
  repo: Catalog,
  access: MembershipReader,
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

export function accessibleRepositories(
  repo: Catalog,
  access: MembershipReader,
  actor: string,
  enterprise: EnterpriseScope,
): AccessibleRepositories {
  return async () => {
    const [memberOrgs, direct] = await Promise.all([
      access.organizations(actor),
      repo.assigned(encodeSubject({ kind: 'user', account: actor })),
    ])
    const owners = new Set(['personal:' + actor, ...direct.map((g) => g.owner)])
    for (const org of [...memberOrgs, ...(await enterprise.peers(memberOrgs))])
      owners.add('organization:' + org)
    const result: Array<AccessibleRepository> = []
    for (const key of owners) {
      const [kind, ownerId] = key.split(':')
      const owner = repositoryOwner(kind, ownerId)
      const rights = await authority(access, actor, enterprise, owner)
      const entries = await directory(repo, key, rights)
      for (const entry of entries) {
        result.push({
          repositoryId: entry.record.repositoryId,
          ownerKind: owner.kind,
          ownerId,
          owner: key,
          name: entry.record.name,
          permission: entry.permission,
          abilities: entry.abilities,
          archived: Boolean(entry.record.archived),
        })
      }
    }
    return result
  }
}

export async function requireManagedRepository(
  access: RepositoryAuthorization,
  kind: Parameters<RepositoryAuthorization>[0],
  ownerId: string,
  name: string,
) {
  const repo = await access(kind, ownerId, name)
  if (!repo.abilities.admin || repo.archived) throw Error('ADMIN_REQUIRED')
  return repo
}

export async function hasRepositoryAccess(
  access: RepositoryAuthorization,
  kind: Parameters<RepositoryAuthorization>[0],
  ownerId: string,
  name: string,
  admin = false,
) {
  try {
    const detail = await access(kind, ownerId, name)
    return !admin || detail.abilities.admin
  } catch {
    return false
  }
}

export async function internalRepositories(repo: Catalog, org: string, link: string) {
  return (await repo.internal(link))
    .filter(
      (r) =>
        r.owner === 'organization:' + org &&
        r.visibility.kind === 'internal' &&
        r.visibility.affiliationId === link,
    )
    .map(({ name, description }) => ({ owner: org, name, description }))
}

export async function accessGrants(
  repo: Catalog,
  access: MembershipReader,
  identity: ReturnType<typeof repositoryOwner>,
  name: string,
  link?: string,
) {
  const { kind, key: owner, scope } = identity

  const grants = await repo.grants(owner, name)
  return Promise.all(
    grants
      .map((g) => ({ ...g, subject: decodeSubject(g.subject) }))
      .filter((g) => g.subject.kind !== 'enterprise' || g.subject.affiliation === link)
      .map(async (g) => {
        const s = g.subject
        const outside =
          s.kind === 'user' && kind === 'organization' && !(await access.role(scope, s.account))
        return {
          type: outside ? 'outside' : s.kind,
          target: s.kind === 'user' ? s.account : s.team,
          level: g.level,
        }
      }),
  )
}

export async function ownerRepositories(
  repo: Catalog,
  access: MembershipReader,
  actor: string,
  enterprise: EnterpriseScope,
  kind: string | undefined,
  id: string,
) {
  const owner = repositoryOwner(kind, kind === 'organization' ? access.scope(id) : id)
  const entries = await directory(
    repo,
    owner.key,
    await authority(access, actor, enterprise, owner),
  )
  return entries.map(({ record, permission }) => ({
    owner: record.owner,
    name: record.name,
    permission,
  }))
}

export async function sharedRepositories(
  repo: Catalog,
  access: MembershipReader,
  actor: string,
  enterprise: EnterpriseScope,
) {
  const subject = encodeSubject({ kind: 'user', account: actor })
  const allowed = new Set<string>()
  const grants = await repo.assigned(subject)
  for (const key of new Set(grants.map((g) => g.owner))) {
    const [kind, id] = key.split(':')
    const rights = await authority(access, actor, enterprise, repositoryOwner(kind, id))
    if (rights.subjects.has(subject)) allowed.add(key)
  }
  return grants
    .filter((g) => allowed.has(g.owner))
    .map((g) => ({ owner: g.owner, name: g.name, permission: g.level }))
}

export async function homeRepositories(
  repo: Catalog,
  access: MembershipReader,
  actor: string,
  enterprise: EnterpriseScope,
  slug: string,
  handle: (id: string) => Promise<string>,
) {
  const [personal, shared] = await Promise.all([
    ownerRepositories(repo, access, actor, enterprise, 'personal', actor),
    sharedRepositories(repo, access, actor, enterprise),
  ])
  return {
    personalRepos: personal.map(({ name, permission }) => ({ owner: slug, name, permission })),
    sharedRepos: await Promise.all(
      shared.map(async ({ owner, name, permission }) => {
        const [kind, id] = owner.split(':')
        return { owner: kind === 'personal' ? await handle(id) : id, name, permission }
      }),
    ),
  }
}

export async function permissionReview(
  repo: Catalog,
  enterprise: EnterpriseScope,
  scope: string,
  actor: string,
  settings: { readIssues: boolean; base: BasePermission },
) {
  const affiliation = await enterprise.resolve(scope, actor)
  const max = affiliation?.policy?.maxBasePermission ?? defaultPolicy.maxBasePermission
  const review = settings.readIssues
    ? []
    : (await repo.owned('organization:' + scope)).map((r) => r.name)
  return { review, max, effective: capPermission(settings.base, max) }
}
