import type { AnyRepositoryAccess } from '../../collaboration/application/collaboration-repository-access.ports'
import type { IssueLookup } from '../../issues/application/issues-issue-access.ports'
import type { OrganizationAccess } from '../../organization/application/organization-access.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import type { ProjectOwnerKind } from '../domain/project-project.aggregates'
import type { ProjectStore } from '../domain/project-project.repositories'
import { project } from './project-project.commands'

export async function listRepositoryProjects(
  projects: ProjectStore,
  sequence: SequenceStore,
  access: OrganizationAccess,
  repoAccess: AnyRepositoryAccess,
  lookupIssue: IssueLookup,
  actor: string,
  ownerKind: ProjectOwnerKind,
  ownerId: string,
  ownerSlug: string,
  repoName: string,
  now: number,
) {
  const detail = await repoAccess(ownerKind, ownerId, repoName)
  const canAccessOwnerProjects =
    ownerKind === 'personal' ? ownerId === actor : Boolean(await access.role(ownerId, actor))
  if (!canAccessOwnerProjects) {
    return {
      ownerKind,
      ownerSlug,
      canViewOwnerProjects: false,
      projects: [],
    }
  }
  const list = (await project(
    projects,
    sequence,
    access,
    lookupIssue,
    actor,
    { action: 'list', ownerKind, ownerId },
    now,
  )) as {
    projects: Array<{
      id: string
      number: number
      title: string
      description: string
      closed: boolean
    }>
  }
  const enriched = await Promise.all(
    list.projects.map(async (p) => {
      const items = await projects.items(p.id)
      const linkedCount = items.filter(
        (item) =>
          item.kind === 'issue' &&
          item.issueRef &&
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
