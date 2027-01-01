import { workPage } from '../../../shared/kernel/work-page'
import type { RepositoryAuthorization } from '../../authorization/contracts'
import type { IssueLookup, IssueWorkQuery } from '../ports/issues-issue-access.ports'
import { issueNumber } from '../domain/issues-issue.aggregates'
import type { IssueStore } from '../domain/issues-issue.repositories'

export function issueLookup(store: IssueStore, repoAccess: RepositoryAuthorization): IssueLookup {
  return async (kind, ownerId, repoName, num) => {
    try {
      const repo = await repoAccess(kind, ownerId, repoName)
      const found = await store.byNumber(repo.repositoryId, issueNumber(num))
      if (!found) return null
      return {
        id: found.id,
        repositoryId: found.repositoryId,
        number: found.number,
        title: found.title,
        state: found.state,
        assignees: found.assignees,
        milestoneNumber: found.milestoneNumber,
      }
    } catch {
      return null
    }
  }
}

export function issueWorkQuery(store: IssueStore): IssueWorkQuery {
  return async (actor, authorizedRepositoryIds, filter) => {
    const allowed = new Set(authorizedRepositoryIds)
    const targetRepoId = filter.repositoryId
    if (!allowed.size || (targetRepoId && !allowed.has(targetRepoId))) {
      return { items: [], nextCursor: null, facets: { labels: [], authors: [], assignees: [] } }
    }

    const scope = filter.scope ?? 'all'
    const rawItems = targetRepoId
      ? await store.list(targetRepoId)
      : scope === 'created'
        ? await store.listByAuthor(actor)
        : scope === 'assigned'
          ? await store.listByAssignee(actor)
          : await store.listByRepositories(authorizedRepositoryIds)

    const authorized = rawItems.filter((item) => {
      if (!allowed.has(item.repositoryId)) return false
      if (scope === 'created' && item.author !== actor) return false
      if (scope === 'assigned' && !item.assignees.includes(actor)) return false
      return true
    })

    const labelsSet = new Set<string>()
    const authorsSet = new Set<string>()
    const assigneesSet = new Set<string>()
    for (const item of authorized) {
      for (const label of item.labels) labelsSet.add(label)
      authorsSet.add(item.author)
      for (const uid of item.assignees) assigneesSet.add(uid)
    }

    const stateFilter = filter.state ?? 'open'
    const labelFilter = filter.label?.trim().toLowerCase() ?? ''
    const authorFilter = filter.author?.trim() ?? ''
    const assigneeFilter = filter.assignee?.trim() ?? ''
    const query = filter.search?.trim().toLowerCase() ?? ''

    const matched = authorized.filter((item) => {
      if (stateFilter !== 'all' && item.state !== stateFilter) return false
      if (labelFilter && !item.labels.includes(labelFilter)) return false
      if (authorFilter && item.author !== authorFilter) return false
      if (assigneeFilter && !item.assignees.includes(assigneeFilter)) return false
      if (!query) return true
      return (
        item.title.toLowerCase().includes(query) ||
        `#${item.number}`.includes(query) ||
        item.labels.some((label) => label.toLowerCase().includes(query))
      )
    })

    const { page, nextCursor } = workPage(matched, filter)
    const counts = await store.commentCounts(page.map((item) => item.id))
    return {
      items: page.map((item) => ({
        id: item.id,
        commentCount: counts.get(item.id) ?? 0,
        repositoryId: item.repositoryId,
        number: item.number,
        title: item.title,
        state: item.state,
        author: item.author,
        labels: item.labels,
        assignees: item.assignees,
        milestoneNumber: item.milestoneNumber,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
      nextCursor,
      facets: {
        labels: [...labelsSet].sort(),
        authors: [...authorsSet].sort(),
        assignees: [...assigneesSet].sort(),
      },
    }
  }
}
