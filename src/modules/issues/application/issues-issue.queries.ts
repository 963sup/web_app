import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { IssueStore } from '../domain/issues-issue.repositories'
import { labelCatalog } from '../domain/issues-issue.aggregates'

export async function issueList(
  store: Pick<IssueStore, 'commentCounts' | 'labels' | 'list' | 'listMilestones'>,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  archived: boolean,
  canWrite: boolean,
  canTriage: boolean,
  canManageLabels: boolean,
) {
  const [items, milestones, names] = await Promise.all([
    store.list(repo.repositoryId),
    store.listMilestones(repo.repositoryId),
    store.labels(repo.repositoryId),
  ])
  const counts = await store.commentCounts(items.map((item) => item.id))
  const milestoneMap = new Map(milestones.map((m) => [m.number, m]))
  items.sort((a, b) => b.number - a.number)
  return {
    repositoryId: repo.repositoryId,
    canWrite: !archived && repo.abilities.createIssue,
    canTriage,
    canManageLabels,
    labelCatalog: Object.fromEntries(
      [...labelCatalog(names, items)].sort(([a], [b]) => a.localeCompare(b)),
    ),
    canEdit: canWrite,
    archived,
    items: items.map((item) => {
      const ms = item.milestoneNumber !== null ? milestoneMap.get(item.milestoneNumber) : null
      return {
        id: item.id,
        commentCount: counts.get(item.id) ?? 0,
        number: item.number,
        title: item.title,
        state: item.state,
        stateReason: item.stateReason,
        author: item.author,
        labels: item.labels,
        assignees: item.assignees,
        milestoneNumber: item.milestoneNumber,
        milestoneTitle: ms?.title ?? null,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      }
    }),
  }
}
export async function issueView(
  store: Pick<IssueStore, 'comments' | 'milestoneByNumber' | 'reactions'>,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  existing: NonNullable<Awaited<ReturnType<IssueStore['byNumber']>>>,
  archived: boolean,
  canWrite: boolean,
  canTriage: boolean,
) {
  const [reactions, comments, milestone] = await Promise.all([
    store.reactions(existing.id),
    store.comments(existing.id),
    existing.milestoneNumber !== null
      ? store.milestoneByNumber(repo.repositoryId, existing.milestoneNumber)
      : Promise.resolve(undefined),
  ])
  comments.sort((a, b) => a.createdAt - b.createdAt)
  return {
    reactions: (['thumbsUp', 'heart'] as const).map((reaction) => ({
      kind: reaction,
      count: reactions.filter((r) => r.kind === reaction).length,
      active: reactions.some((r) => r.kind === reaction && r.actor === actor),
    })),
    issue: existing,
    stateAction: canTriage
      ? existing.state === 'open'
        ? ({ state: 'closed', reason: 'completed' } as const)
        : ({ state: 'open', reason: 'reopened' } as const)
      : null,
    milestone: milestone ?? null,
    comments,
    canWrite,
    canTriage,
    canComment: !archived,
    archived,
  }
}
