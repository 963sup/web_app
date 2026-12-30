import type { RepositoryId } from '../../../shared/kernel/repository-id'

type IssueSummary = {
  id: string
  repositoryId: RepositoryId
  number: number
  title: string
  state: 'open' | 'closed'
  assignees?: ReadonlyArray<string>
  milestoneNumber?: number | null
}

export type IssueLookup = (
  kind: 'personal' | 'organization',
  ownerId: string,
  repo: string,
  number: number,
) => Promise<IssueSummary | null>

type IssueWorkScope = 'all' | 'created' | 'assigned'
type IssueWorkSort = 'updated' | 'created'

type IssueWorkFilter = {
  state?: 'all' | 'open' | 'closed'
  scope?: IssueWorkScope
  repositoryId?: RepositoryId
  label?: string
  author?: string
  assignee?: string
  search?: string
  sort?: IssueWorkSort
  cursor?: string
  limit?: number
}

type IssueWorkItem = {
  commentCount: number
  id: string
  repositoryId: RepositoryId
  number: number
  title: string
  state: 'open' | 'closed'
  author: string
  labels: ReadonlyArray<string>
  assignees: ReadonlyArray<string>
  milestoneNumber: number | null
  createdAt: number
  updatedAt: number
}

type IssueWorkPage = {
  items: ReadonlyArray<IssueWorkItem>
  nextCursor: string | null
  facets: {
    labels: ReadonlyArray<string>
    authors: ReadonlyArray<string>
    assignees: ReadonlyArray<string>
  }
}

export type IssueWorkQuery = (
  actor: string,
  authorizedRepositoryIds: ReadonlyArray<RepositoryId>,
  filter: IssueWorkFilter,
) => Promise<IssueWorkPage>
