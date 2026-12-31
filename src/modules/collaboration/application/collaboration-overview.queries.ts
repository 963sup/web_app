import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import { repositoryName } from '../domain/collaboration-repository-name.value-objects'
import { repositoryOwner } from '../domain/collaboration-owner.value-objects'
import { grantLevels } from '../domain/collaboration-repository.aggregates'
import type { WorkspaceCatalog } from '../domain/collaboration-repository.repositories'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'

import {
  accessGrants,
  accessibleRepositories,
  authority,
  view,
} from './collaboration-repository.queries'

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
      canConfigureLocation: owner.kind === 'organization' && rights.admin && !detail.archived,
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
