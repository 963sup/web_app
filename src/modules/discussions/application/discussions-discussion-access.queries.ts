import type {
  DiscussionCategory,
  DiscussionWorkQuery,
} from '../ports/discussions-discussion-access.ports'
import type { DiscussionStore } from '../domain/discussions-discussion.repositories'

const categoryOrder: ReadonlyArray<DiscussionCategory> = [
  'general',
  'qna',
  'ideas',
  'announcements',
]

export function discussionWorkQuery(store: DiscussionStore): DiscussionWorkQuery {
  return async (actor, authorizedRepositoryIds, filter) => {
    const allowed = new Set(authorizedRepositoryIds)
    if (!allowed.size) {
      return { items: [], nextCursor: null, facets: { categories: [], authors: [] } }
    }
    const targetRepoId = filter.repositoryId
    if (targetRepoId && !allowed.has(targetRepoId)) {
      return { items: [], nextCursor: null, facets: { categories: [], authors: [] } }
    }

    const scope = filter.scope ?? 'all'
    const rawItems = targetRepoId
      ? await store.list(targetRepoId)
      : scope === 'created'
        ? await store.listByAuthor(actor)
        : await store.listByRepositories(authorizedRepositoryIds)

    const authorized = rawItems.filter((item) => {
      if (!allowed.has(item.repositoryId)) return false
      if (scope === 'created' && item.author !== actor) return false
      return true
    })

    const categoriesSet = new Set<DiscussionCategory>()
    const authorsSet = new Set<string>()
    for (const item of authorized) {
      categoriesSet.add(item.category)
      authorsSet.add(item.author)
    }

    const categoryFilter = filter.category ?? 'all'
    const answeredFilter = filter.answered ?? 'all'
    const lockedFilter = filter.locked ?? 'all'
    const authorFilter = filter.author?.trim() ?? ''
    const query = filter.search?.trim().toLowerCase() ?? ''

    const matched = authorized.filter((item) => {
      const answered = item.answerCommentId !== null
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (answeredFilter === 'answered' && !answered) return false
      if (answeredFilter === 'unanswered' && answered) return false
      if (lockedFilter === 'locked' && !item.locked) return false
      if (lockedFilter === 'unlocked' && item.locked) return false
      if (authorFilter && item.author !== authorFilter) return false
      if (!query) return true
      return (
        item.title.toLowerCase().includes(query) ||
        `#${item.number}`.includes(query) ||
        item.category.toLowerCase().includes(query)
      )
    })

    const sortKey = filter.sort === 'created' ? 'createdAt' : 'updatedAt'
    matched.sort((a, b) => {
      const diff = b[sortKey] - a[sortKey]
      if (diff !== 0) return diff
      return b.id.localeCompare(a.id)
    })

    const limit = Math.min(Math.max(Math.trunc(filter.limit ?? 25) || 25, 1), 100)
    const offset = filter.cursor ? Number.parseInt(filter.cursor, 10) : 0
    const safeOffset = Number.isSafeInteger(offset) && offset > 0 ? offset : 0
    const page = matched.slice(safeOffset, safeOffset + limit)
    const nextCursor = safeOffset + limit < matched.length ? String(safeOffset + limit) : null

    return {
      items: page.map((item) => ({
        id: item.id,
        repositoryId: item.repositoryId,
        number: item.number,
        category: item.category,
        title: item.title,
        author: item.author,
        locked: item.locked,
        answered: item.answerCommentId !== null,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
      nextCursor,
      facets: {
        categories: categoryOrder.filter((category) => categoriesSet.has(category)),
        authors: [...authorsSet].sort(),
      },
    }
  }
}
