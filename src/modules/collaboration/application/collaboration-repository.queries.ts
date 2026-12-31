import { decodeSubject, encodeSubject } from '../domain/collaboration-grant-subject.value-objects'
import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import type {
  AccessibleRepositories,
  AccessibleRepository,
  AnyRepositoryAccess,
  RepositoryAssigneeEligibility,
} from '../ports/collaboration-repository-access.ports'
import { repositoryName } from '../domain/collaboration-repository-name.value-objects'
import { repositoryOwner } from '../domain/collaboration-owner.value-objects'
import {
  capabilities,
  permission as displayPermission,
  grantLevels,
  internalRead,
} from '../domain/collaboration-repository.aggregates'
import type { Level, Repository } from '../domain/collaboration-repository.aggregates'
import type { Catalog, WorkspaceCatalog } from '../domain/collaboration-repository.repositories'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'

type BasePermission = 'none' | 'read' | 'triage' | 'moderate' | 'write'
const defaultPolicy = {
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
  const governance =
    organization && access.governance
      ? await access.governance(scope, actor)
      : { sources: [], assignments: [], limits: [] as Array<string>, readIssues: false }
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
  levels.push(...rights.sources.map((s) => s.level))
  if (rights.admin) levels.push('admin')
  const abilities = capabilities(levels)
  const permitted = (key: string) =>
    !record.archived && abilities.admin && (rights.admin || rights.limits.includes(key))
  const level = displayPermission(rights.admin, levels)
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
    abilities: { ...abilities, createIssue: abilities.triage || rights.readIssues },
    revision: record.revision ?? 0,
    sources: rights.admin ? rights.assignments : abilities.admin ? rights.sources : [],
    base: abilities.admin ? rights.basePermission : undefined,
    approvalScope: owner + ':' + (record.ownershipRevision ?? 0),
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
  if (rights.admin)
    return (await repo.owned(owner)).map((r) => ({ owner, name: r.name, permission: 'admin' }))
  const levels = new Map<string, Array<Level>>()
  const all: Array<Level> = rights.sources.map((s) => s.level)
  if (rights.member && rights.basePermission !== 'none') all.push(rights.basePermission)
  if (all.length) for (const record of await repo.owned(owner)) levels.set(record.name, all)
  if (rights.link && rights.insider && rights.policy.allowInternalRepositories)
    for (const record of await repo.internal(rights.link))
      if (record.owner === owner)
        levels.set(record.name, [...(levels.get(record.name) ?? []), 'read'])
  for (const subject of rights.subjects) {
    for (const g of await repo.assigned(subject, owner)) {
      levels.set(g.name, [...(levels.get(g.name) ?? []), g.level])
    }
  }
  return [...levels].map(([name, paths]) => {
    const level = displayPermission(false, paths)
    if (!level) throw Error('Invalid repository projection')
    return { owner, name, permission: level }
  })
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
  access: OrganizationAccess,
  enterprise: EnterpriseScope,
  eligible: (id: string) => Promise<boolean>,
  target: { kind: 'personal' | 'organization'; ownerId: string; name: string; repository: string },
) {
  return async (by: string, scope: string): Promise<AnyRepositoryAccess | null> => {
    if (!(await eligible(by))) return null
    try {
      const { kind, ownerId, name, repository } = target
      const repo = await anyRepositoryAccess(catalog, access, by, enterprise)(kind, ownerId, name)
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

export function accessibleRepositories(
  repo: Catalog,
  access: OrganizationAccess,
  actor: string,
  enterprise: EnterpriseScope,
): AccessibleRepositories {
  return async () => {
    const records = new Map<string, Repository>()
    const levels = new Map<string, { admin: boolean; paths: Array<Level> }>()
    const keyOf = (owner: string, name: string) => owner + ':' + name
    const addLevel = (record: Repository, level: Level) => {
      const key = keyOf(record.owner, record.name)
      records.set(key, record)
      const current = levels.get(key) ?? { admin: false, paths: [] }
      if (level === 'admin') current.admin = true
      else current.paths.push(level)
      levels.set(key, current)
    }

    const subjects = new Set([encodeSubject({ kind: 'user', account: actor })])
    const personalKey = 'personal:' + actor
    const [personalRepos, memberOrgs] = await Promise.all([
      repo.owned(personalKey),
      access.organizations(actor),
    ])
    for (const record of personalRepos) addLevel(record, 'admin')

    const seenInternalLinks = new Set<string>()
    const orgReads = await Promise.all(
      memberOrgs.map(async (org) => {
        const scope = access.scope(org)
        const [role, rawBase, affiliation] = await Promise.all([
          access.role(scope, actor),
          access.basePermission ? access.basePermission(scope) : Promise.resolve('none' as const),
          enterprise.resolve(scope, actor),
        ])
        if (!role) return null
        const teams = role === 'member' ? await access.teams(scope, actor) : []
        const policy = affiliation?.policy ?? defaultPolicy
        const basePermission = affiliation
          ? capPermission(rawBase, policy.maxBasePermission)
          : rawBase
        const governance = access.governance
          ? await access.governance(scope, actor)
          : { sources: [] }
        return { scope, role, teams, affiliation, policy, basePermission, ...governance }
      }),
    )

    const ownedLoads: Array<Promise<void>> = []
    const internalLoads: Array<Promise<void>> = []
    for (const entry of orgReads) {
      if (!entry) continue
      const orgKey = 'organization:' + entry.scope
      if (entry.role === 'owner') {
        ownedLoads.push(
          repo.owned(orgKey).then((list) => {
            for (const record of list) addLevel(record, 'admin')
          }),
        )
      } else if (entry.basePermission !== 'none' || entry.sources.length) {
        const base = entry.basePermission
        ownedLoads.push(
          repo.owned(orgKey).then((list) => {
            for (const record of list) {
              if (base !== 'none') addLevel(record, base)
              for (const source of entry.sources) addLevel(record, source.level)
            }
          }),
        )
      }
      for (const team of entry.teams) {
        subjects.add(encodeSubject({ kind: 'team', org: entry.scope, team }))
      }
      if (entry.affiliation?.member) {
        for (const team of entry.affiliation.teams) {
          subjects.add(
            encodeSubject({ kind: 'enterprise', affiliation: entry.affiliation.link, team }),
          )
        }
        if (
          entry.policy.allowInternalRepositories &&
          !seenInternalLinks.has(entry.affiliation.link)
        ) {
          seenInternalLinks.add(entry.affiliation.link)
          internalLoads.push(
            repo.internal(entry.affiliation.link).then((list) => {
              for (const record of list) addLevel(record, 'read')
            }),
          )
        }
      }
    }

    const grantBatches = [...subjects].map((subject) => repo.assigned(subject))
    const [, , grantResults] = await Promise.all([
      Promise.all(ownedLoads),
      Promise.all(internalLoads),
      Promise.all(grantBatches),
    ])

    const missing = new Map<string, { owner: string; name: string }>()
    for (const grantList of grantResults) {
      for (const grant of grantList) {
        const key = keyOf(grant.owner, grant.name)
        const existing = records.get(key)
        if (existing) {
          addLevel(existing, grant.level)
        } else {
          missing.set(key, { owner: grant.owner, name: grant.name })
          const current = levels.get(key) ?? { admin: false, paths: [] }
          current.paths.push(grant.level)
          levels.set(key, current)
        }
      }
    }

    if (missing.size > 0) {
      const loaded = await Promise.all(
        [...missing.values()].map((entry) => repo.load(entry.owner, entry.name)),
      )
      for (const record of loaded) {
        if (!record) continue
        const key = keyOf(record.owner, record.name)
        records.set(key, record)
      }
    }

    const result: Array<AccessibleRepository> = []
    for (const [key, record] of records) {
      const entry = levels.get(key)
      if (!entry) continue
      const level = displayPermission(entry.admin, entry.paths)
      if (!level) continue
      const colon = record.owner.indexOf(':')
      const rawKind = colon > 0 ? record.owner.slice(0, colon) : ''
      if (rawKind !== 'personal' && rawKind !== 'organization') continue
      const ownerId = record.owner.slice(colon + 1)
      result.push({
        repositoryId: record.repositoryId,
        ownerKind: rawKind,
        ownerId,
        owner: record.owner,
        name: record.name,
        permission: level,
        abilities: capabilities(entry.admin ? [...entry.paths, 'admin'] : entry.paths),
        archived: Boolean(record.archived),
      })
    }
    return result
  }
}

export async function requireManagedRepository(
  access: AnyRepositoryAccess,
  kind: Parameters<AnyRepositoryAccess>[0],
  ownerId: string,
  name: string,
) {
  const repo = await access(kind, ownerId, name)
  if (!repo.abilities.admin || repo.archived) throw Error('ADMIN_REQUIRED')
  return repo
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
  access: OrganizationAccess,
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

export async function repositoryOverview(
  repo: WorkspaceCatalog,
  access: OrganizationAccess,
  actor: string,
  enterprise: EnterpriseScope,
  owner: { kind: 'personal' | 'organization'; targetId: string },
  rawName: string,
) {
  const identity = repositoryOwner(
    owner.kind,
    owner.kind === 'organization' ? access.scope(owner.targetId) : owner.targetId,
  )
  const rights = await authority(access, actor, enterprise, identity)
  const name = repositoryName(rawName)
  const detail = await view(repo, identity.key, name, rights)
  const [rawGrants, stars] = await Promise.all([
    detail.abilities.admin ? accessGrants(repo, access, identity, name, rights.link) : [],
    repo.starSummary(actor, detail.repositoryId),
  ])
  const canManageAccess = detail.abilities.admin && !detail.archived
  const canGrantTeam = canManageAccess && owner.kind === 'organization'
  return {
    detail,
    actions: {
      grantLevels: canManageAccess ? grantLevels(owner.kind) : [],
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
      archiveAction: detail.abilities.admin ? (detail.archived ? 'unarchive' : 'archive') : null,
      canWrite: !detail.archived && detail.abilities.maintain,
      canAdmin: detail.abilities.admin,
    } as const,
    rawGrants: rawGrants.map(
      (g) =>
        ({
          ...g,
          changeAction:
            g.type === 'team' ? 'team' : g.type === 'enterprise' ? 'enterpriseTeam' : 'grant',
          removeAction:
            g.type === 'team' ? 'unteam' : g.type === 'enterprise' ? 'unenterprise' : 'revoke',
        }) as const,
    ),
    stars,
    canViewProjects: owner.kind === 'personal' ? actor === owner.targetId : rights.member,
  }
}

export async function repositoryDiscovery(
  repositories: WorkspaceCatalog,
  access: OrganizationAccess,
  actor: string,
  enterpriseScope: EnterpriseScope,
  op: 'stars' | 'weeklyTrending' | 'recommendedRepos',
  now: number,
  handle: (id: string) => Promise<string>,
) {
  const handles = new Map<string, Promise<string>>()
  function ownerLabel(kind: string, id: string) {
    if (kind !== 'personal') return id
    const label = handles.get(id) ?? handle(id)
    handles.set(id, label)
    return label
  }
  if (op === 'stars') {
    const ids = await repositories.starsBy(actor)
    if (!ids.size) return []
    const visible = await accessibleRepositories(repositories, access, actor, enterpriseScope)()
    return Promise.all(
      visible
        .filter((item) => ids.has(item.repositoryId))
        .map(async ({ ownerKind, ownerId, name, permission }) => ({
          owner: await ownerLabel(ownerKind, ownerId),
          name,
          permission,
        })),
    )
  }

  const stars = op === 'recommendedRepos' ? await repositories.starsBy(actor) : undefined
  if (stars && !stars.size) return { items: [] }
  const visible = await accessibleRepositories(repositories, access, actor, enterpriseScope)()
  const totals = stars
    ? new Map<string, { count: number; latest: number }>()
    : await repositories.weeklyStars(
        visible.map((repo) => repo.repositoryId),
        now,
      )
  if (stars) {
    for (const repo of visible) {
      const time = stars.get(repo.repositoryId)
      if (time === undefined) continue
      const prior = totals.get(repo.owner)
      totals.set(repo.owner, {
        count: (prior?.count ?? 0) + 1,
        latest: Math.max(prior?.latest ?? 0, time),
      })
    }
  }
  const top = visible
    .flatMap((repo) => {
      if (stars && (repo.archived || stars.has(repo.repositoryId))) return []
      const stats = totals.get(stars ? repo.owner : repo.repositoryId)
      return stats ? [{ repo, ...stats }] : []
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.latest - a.latest ||
        a.repo.repositoryId.localeCompare(b.repo.repositoryId),
    )
    .slice(0, stars ? 5 : 10)
  const items = await Promise.all(
    top.map(async ({ repo, count }) => ({
      owner: await ownerLabel(repo.ownerKind, repo.ownerId),
      name: repo.name,
      ...(stars ? {} : { count }),
    })),
  )
  return { items }
}

export async function ownerRepositories(
  repo: Catalog,
  access: OrganizationAccess,
  actor: string,
  enterprise: EnterpriseScope,
  kind: string | undefined,
  id: string,
) {
  const owner = repositoryOwner(kind, kind === 'organization' ? access.scope(id) : id)
  return directory(repo, owner.key, await authority(access, actor, enterprise, owner))
}

export async function sharedRepositories(repo: Catalog, actor: string) {
  return (await repo.assigned(encodeSubject({ kind: 'user', account: actor }))).map((g) => ({
    owner: g.owner,
    name: g.name,
    permission: g.level,
  }))
}

export async function homeRepositories(
  repo: Catalog,
  access: OrganizationAccess,
  actor: string,
  enterprise: EnterpriseScope,
  slug: string,
  handle: (id: string) => Promise<string>,
) {
  const [personal, shared] = await Promise.all([
    ownerRepositories(repo, access, actor, enterprise, 'personal', actor),
    sharedRepositories(repo, actor),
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
