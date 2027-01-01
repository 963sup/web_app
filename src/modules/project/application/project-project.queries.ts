import { organizationAuthority } from '../../authorization/policy'
import type { RepositoryAuthorization } from '../../authorization/contracts'
import type { IssueLookup } from '../../issues/contracts'
import type { MembershipReader } from '../../membership/contracts'
import type { ProjectOwnerKind } from '../domain/project-project.aggregates'
import type { ProjectStore } from '../domain/project-project.repositories'
import { projectNumber } from '../domain/project-project.aggregates'
import type { ProjectView } from './project-workspace.dtos'

async function projectOwnerRights(
  access: MembershipReader,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
) {
  const ownerScope = kind === 'organization' ? access.scope(ownerId) : ownerId
  if (kind === 'personal')
    return { ownerScope, canWrite: ownerScope === actor, canAdmin: ownerScope === actor }
  const { canRead, canAdmin } = await organizationAuthority(access, ownerScope, actor)
  return { ownerScope, canWrite: canRead, canAdmin }
}

export async function canAccessProjectOwner(
  access: MembershipReader,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
  admin = false,
) {
  const rights = await projectOwnerRights(access, kind, ownerId, actor)
  return admin ? rights.canAdmin : rights.canWrite
}

export async function authorizeProjectOwner(
  access: MembershipReader,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
) {
  const rights = await projectOwnerRights(access, kind, ownerId, actor)
  if (!rights.canWrite) throw Error('Denied')
  return rights
}

export async function requireManagedProject(
  store: ProjectStore,
  access: MembershipReader,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
  number: number,
) {
  const rights = await projectOwnerRights(access, kind, ownerId, actor)
  if (!rights.canAdmin) throw Error('ADMIN_REQUIRED')
  const existing = await store.byNumber(kind, rights.ownerScope, projectNumber(number))
  if (!existing) throw Error('Not found')
  return existing
}

export async function listProjects(
  store: ProjectStore,
  access: MembershipReader,
  actor: string,
  kind: ProjectOwnerKind,
  id: string,
) {
  const rights = await authorizeProjectOwner(access, kind, id, actor)
  const ownerId = rights.ownerScope

  const rows = await store.list(kind, ownerId)
  rows.sort((a, b) => b.number - a.number)
  return {
    canCreate: rights.canWrite,
    projects: rows.map((p) => ({
      id: p.id,
      number: p.number,
      title: p.title,
      description: p.description,
      closed: p.closed,
    })),
  }
}
export async function projectView(
  store: Pick<ProjectStore, 'items' | 'fields'>,
  issues: IssueLookup,
  current: NonNullable<Awaited<ReturnType<ProjectStore['byNumber']>>>,
  rights: { canWrite: boolean },
) {
  const [rawItems, rawFields] = await Promise.all([
    store.items(current.id),
    store.fields(current.id),
  ])
  rawItems.sort((a, b) => a.createdAt - b.createdAt)
  rawFields.sort((a, b) => a.createdAt - b.createdAt)
  const items = await Promise.all(
    rawItems.map(async (item) => {
      if (item.kind !== 'issue' || !item.issueRef)
        return {
          id: item.id,
          kind: item.kind,
          title: item.title,
          status: item.status,
          fieldValues: item.fieldValues,
          redacted: false,
          issueRef: null,
          issueState: null,
        }
      const live = await issues(
        item.issueRef.ownerKind,
        item.issueRef.ownerId,
        item.issueRef.repo,
        item.issueRef.number,
      )
      if (!live || live.repositoryId !== item.issueRef.repositoryId)
        return {
          id: item.id,
          kind: 'issue' as const,
          title: '無權限檢視此儲存庫議題',
          status: item.status,
          fieldValues: {},
          redacted: true,
          issueRef: null,
          issueState: null,
        }
      return {
        id: item.id,
        kind: 'issue' as const,
        title: live.title,
        status: item.status,
        fieldValues: item.fieldValues,
        redacted: false,
        issueRef: item.issueRef,
        issueState: live.state,
      }
    }),
  )
  const visible = items.filter((item) => !item.redacted)
  const open = visible.filter((item) => item.status !== 'done')
  return {
    risk: {
      visible: visible.length,
      open: open.length,
      conflicts: visible.filter(
        (item) => item.issueState && (item.issueState === 'closed') !== (item.status === 'done'),
      ).length,
      closedWithOpen: current.closed && open.length > 0,
      samples: open.slice(0, 5).map(({ title, status }) => ({ title, status })),
    },
    project: current,
    nextState: rights.canWrite ? (current.closed ? 'open' : 'closed') : null,
    fields: rawFields,
    items,
    canWrite: rights.canWrite,
  } satisfies ProjectView
}

export async function listRepositoryProjects(
  projects: ProjectStore,
  access: MembershipReader,
  repoAccess: RepositoryAuthorization,
  actor: string,
  ownerKind: ProjectOwnerKind,
  ownerId: string,
  ownerSlug: string,
  repoName: string,
) {
  const detail = await repoAccess(ownerKind, ownerId, repoName)
  const canAccessOwnerProjects = await canAccessProjectOwner(access, ownerKind, ownerId, actor)
  if (!canAccessOwnerProjects) {
    return {
      ownerKind,
      ownerSlug,
      canViewOwnerProjects: false,
      projects: [],
    }
  }
  const list = await listProjects(projects, access, actor, ownerKind, ownerId)
  const enriched = await Promise.all(
    list.projects.map(async (p) => {
      const items = await projects.items(p.id)
      const linkedCount = items.filter(
        (item) =>
          item.kind === 'issue' &&
          item.issueRef &&
          item.issueRef.repositoryId === detail.repositoryId &&
          item.issueRef.ownerKind === ownerKind &&
          item.issueRef.ownerId === ownerId &&
          item.issueRef.repo === detail.name,
      ).length
      return {
        number: p.number,
        title: p.title,
        description: p.description,
        closed: p.closed,
        linkedCount,
      }
    }),
  )
  return {
    ownerKind,
    ownerSlug,
    canViewOwnerProjects: true,
    projects: enriched,
  }
}
