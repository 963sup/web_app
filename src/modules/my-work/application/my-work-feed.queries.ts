import type {
  AccessibleRepositories,
  AccessibleRepository,
} from '../../collaboration/ports/collaboration-repository-access.ports'
import type { DiscussionWorkQuery } from '../../discussions/ports/discussions-discussion-access.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { IssueWorkQuery } from '../../issues/ports/issues-issue-access.ports'
import type {
  MyWorkDiscussionAnswered,
  MyWorkDiscussionCategory,
  MyWorkDiscussionLocked,
  MyWorkDiscussionScope,
  MyWorkDiscussionsPageDto,
  MyWorkFeedDto,
  MyWorkIssueScope,
  MyWorkIssueState,
  MyWorkIssuesPageDto,
  MyWorkKind,
  MyWorkRepositoryFacet,
  MyWorkSort,
  MyWorkUserFacet,
} from './my-work-feed.dtos'

export type MyWorkFeedRequest = {
  kind: MyWorkKind
  repository?: string
  search?: string
  sort?: MyWorkSort
  cursor?: string
  limit?: number
  state?: MyWorkIssueState
  issueScope?: MyWorkIssueScope
  label?: string
  author?: string
  assignee?: string
  category?: MyWorkDiscussionCategory
  answered?: MyWorkDiscussionAnswered
  locked?: MyWorkDiscussionLocked
  discussionScope?: MyWorkDiscussionScope
}

export type MyWorkFeedDeps = {
  accessibleRepositories: AccessibleRepositories
  queryIssues: IssueWorkQuery
  queryDiscussions: DiscussionWorkQuery
  directory: Pick<UserDirectoryPort, 'displayUser'>
}

function createLabelCache(directory: Pick<UserDirectoryPort, 'displayUser'>) {
  const pending = new Map<string, Promise<string>>()
  return (uid: string) => {
    const existing = pending.get(uid)
    if (existing) return existing
    const next = directory.displayUser(uid)
    pending.set(uid, next)
    return next
  }
}

async function resolveUserFacets(
  uids: ReadonlyArray<string>,
  labelFor: (uid: string) => Promise<string>,
): Promise<ReadonlyArray<MyWorkUserFacet>> {
  const resolved = await Promise.all(uids.map(async (id) => ({ id, label: await labelFor(id) })))
  return resolved.sort((a, b) => a.label.localeCompare(b.label))
}

export async function queryMyWorkFeed(
  deps: MyWorkFeedDeps,
  actor: string,
  request: MyWorkFeedRequest,
): Promise<MyWorkFeedDto> {
  const repos = await deps.accessibleRepositories()
  const labelFor = createLabelCache(deps.directory)

  const enriched = await Promise.all(
    repos.map(async (repo: AccessibleRepository) => {
      const owner = repo.ownerKind === 'personal' ? await labelFor(repo.ownerId) : repo.ownerId
      return {
        ...repo,
        ownerHandle: owner,
        key: `${owner}/${repo.name}`.toLowerCase(),
      }
    }),
  )
  const byId = new Map(enriched.map((repo) => [repo.repositoryId, repo]))
  const byKey = new Map(enriched.map((repo) => [repo.key, repo]))
  const authorizedIds = enriched.map((repo) => repo.repositoryId)

  const repositoryFacets: ReadonlyArray<MyWorkRepositoryFacet> = [...enriched]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((repo) => ({
      key: `${repo.ownerHandle}/${repo.name}`,
      owner: repo.ownerHandle,
      repo: repo.name,
      archived: repo.archived,
    }))

  const repoKeyFilter = request.repository?.trim().toLowerCase() ?? ''
  const selectedRepo = repoKeyFilter ? byKey.get(repoKeyFilter) : undefined

  if (repoKeyFilter && !selectedRepo) {
    if (request.kind === 'discussions') {
      return {
        kind: 'discussions',
        items: [],
        nextCursor: null,
        facets: { repositories: repositoryFacets, categories: [], authors: [] },
      }
    }
    return {
      kind: 'issues',
      items: [],
      nextCursor: null,
      facets: { repositories: repositoryFacets, labels: [], authors: [], assignees: [] },
    }
  }

  if (request.kind === 'discussions') {
    const page = await deps.queryDiscussions(actor, authorizedIds, {
      repositoryId: selectedRepo?.repositoryId,
      scope: request.discussionScope,
      category: request.category,
      answered: request.answered,
      locked: request.locked,
      author: request.author,
      search: request.search,
      sort: request.sort,
      cursor: request.cursor,
      limit: request.limit,
    })
    const [items, authors] = await Promise.all([
      Promise.all(
        page.items.map(async (item) => {
          const repo = byId.get(item.repositoryId)
          if (!repo) return null
          return {
            id: item.id,
            owner: repo.ownerHandle,
            repo: repo.name,
            archived: repo.archived,
            number: item.number,
            category: item.category,
            title: item.title,
            authorLabel: await labelFor(item.author),
            locked: item.locked,
            answered: item.answered,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          }
        }),
      ),
      resolveUserFacets(page.facets.authors, labelFor),
    ])
    const result: MyWorkDiscussionsPageDto = {
      kind: 'discussions',
      items: items.filter((item): item is NonNullable<typeof item> => item !== null),
      nextCursor: page.nextCursor,
      facets: {
        repositories: repositoryFacets,
        categories: page.facets.categories,
        authors,
      },
    }
    return result
  }

  const page = await deps.queryIssues(actor, authorizedIds, {
    repositoryId: selectedRepo?.repositoryId,
    scope: request.issueScope,
    state: request.state,
    label: request.label,
    author: request.author,
    assignee: request.assignee,
    search: request.search,
    sort: request.sort,
    cursor: request.cursor,
    limit: request.limit,
  })
  const [items, authors, assignees] = await Promise.all([
    Promise.all(
      page.items.map(async (item) => {
        const repo = byId.get(item.repositoryId)
        if (!repo) return null
        return {
          id: item.id,
          owner: repo.ownerHandle,
          repo: repo.name,
          archived: repo.archived,
          number: item.number,
          title: item.title,
          state: item.state,
          authorLabel: await labelFor(item.author),
          labels: item.labels,
          assigneeLabels: await Promise.all(item.assignees.map(labelFor)),
          commentCount: item.commentCount,
          milestoneNumber: item.milestoneNumber,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        }
      }),
    ),
    resolveUserFacets(page.facets.authors, labelFor),
    resolveUserFacets(page.facets.assignees, labelFor),
  ])
  const result: MyWorkIssuesPageDto = {
    kind: 'issues',
    items: items.filter((item): item is NonNullable<typeof item> => item !== null),
    nextCursor: page.nextCursor,
    facets: {
      repositories: repositoryFacets,
      labels: page.facets.labels,
      authors,
      assignees,
    },
  }
  return result
}
