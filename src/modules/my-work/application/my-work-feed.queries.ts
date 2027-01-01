import type { AccessibleRepositories } from '../../authorization/contracts'
import type { DiscussionWorkQuery } from '../../discussions/contracts'
import type { UserDirectoryPort } from '../../identity/contracts'
import type { IssueWorkQuery } from '../../issues/contracts'
import type { MyWorkFeedRequest } from './my-work-api.dtos'
import type { MyWorkFeedDto, MyWorkUserFacet } from './my-work-feed.dtos'

type MyWorkFeedDeps = {
  accessibleRepositories: AccessibleRepositories
  queryIssues: IssueWorkQuery
  queryDiscussions: DiscussionWorkQuery
  directory: Pick<UserDirectoryPort, 'displayUser'>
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
  const labelFor = deps.directory.displayUser

  const enriched = await Promise.all(
    repos.map(async (repo) => {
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

  const repositoryFacets = [...enriched]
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

  const filters = { ...request, repositoryId: selectedRepo?.repositoryId }
  if (request.kind === 'discussions') {
    const page = await deps.queryDiscussions(actor, authorizedIds, {
      ...filters,
      scope: request.scope === 'assigned' ? undefined : request.scope,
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
    return {
      kind: 'discussions',
      items: items.filter((item): item is NonNullable<typeof item> => item !== null),
      nextCursor: page.nextCursor,
      facets: {
        repositories: repositoryFacets,
        categories: page.facets.categories,
        authors,
      },
    }
  }

  const page = await deps.queryIssues(actor, authorizedIds, filters)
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
  return {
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
}
