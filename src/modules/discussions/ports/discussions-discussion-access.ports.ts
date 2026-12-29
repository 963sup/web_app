import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type DiscussionCategory = 'general' | 'qna' | 'ideas' | 'announcements'
type DiscussionWorkScope = 'all' | 'created'
type DiscussionWorkSort = 'updated' | 'created'

type DiscussionWorkFilter = {
  category?: 'all' | DiscussionCategory
  answered?: 'all' | 'answered' | 'unanswered'
  locked?: 'all' | 'locked' | 'unlocked'
  scope?: DiscussionWorkScope
  repositoryId?: RepositoryId
  author?: string
  search?: string
  sort?: DiscussionWorkSort
  cursor?: string
  limit?: number
}

type DiscussionWorkItem = {
  id: string
  repositoryId: RepositoryId
  number: number
  category: DiscussionCategory
  title: string
  author: string
  locked: boolean
  answered: boolean
  createdAt: number
  updatedAt: number
}

type DiscussionWorkPage = {
  items: ReadonlyArray<DiscussionWorkItem>
  nextCursor: string | null
  facets: {
    categories: ReadonlyArray<DiscussionCategory>
    authors: ReadonlyArray<string>
  }
}

export type DiscussionWorkQuery = (
  actor: string,
  authorizedRepositoryIds: ReadonlyArray<RepositoryId>,
  filter: DiscussionWorkFilter,
) => Promise<DiscussionWorkPage>
