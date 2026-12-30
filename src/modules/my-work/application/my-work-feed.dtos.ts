export type MyWorkKind = 'issues' | 'discussions'
export type MyWorkSort = 'updated' | 'created'
export type MyWorkIssueState = 'all' | 'open' | 'closed'
export type MyWorkIssueScope = 'all' | 'created' | 'assigned'
export type MyWorkDiscussionCategory = 'all' | 'general' | 'qna' | 'ideas' | 'announcements'
export type MyWorkDiscussionAnswered = 'all' | 'answered' | 'unanswered'
export type MyWorkDiscussionLocked = 'all' | 'locked' | 'unlocked'
export type MyWorkDiscussionScope = 'all' | 'created'

export type MyWorkRepositoryFacet = {
  key: string
  owner: string
  repo: string
  archived: boolean
}

export type MyWorkUserFacet = {
  id: string
  label: string
}

export type MyWorkIssueItemDto = {
  id: string
  owner: string
  repo: string
  archived: boolean
  number: number
  title: string
  state: 'open' | 'closed'
  authorLabel: string
  labels: ReadonlyArray<string>
  assigneeLabels: ReadonlyArray<string>
  commentCount: number
  milestoneNumber: number | null
  createdAt: number
  updatedAt: number
}

export type MyWorkDiscussionItemDto = {
  id: string
  owner: string
  repo: string
  archived: boolean
  number: number
  category: 'general' | 'qna' | 'ideas' | 'announcements'
  title: string
  authorLabel: string
  locked: boolean
  answered: boolean
  createdAt: number
  updatedAt: number
}

export type MyWorkIssuesPageDto = {
  kind: 'issues'
  items: ReadonlyArray<MyWorkIssueItemDto>
  nextCursor: string | null
  facets: {
    repositories: ReadonlyArray<MyWorkRepositoryFacet>
    labels: ReadonlyArray<string>
    authors: ReadonlyArray<MyWorkUserFacet>
    assignees: ReadonlyArray<MyWorkUserFacet>
  }
}

export type MyWorkDiscussionsPageDto = {
  kind: 'discussions'
  items: ReadonlyArray<MyWorkDiscussionItemDto>
  nextCursor: string | null
  facets: {
    repositories: ReadonlyArray<MyWorkRepositoryFacet>
    categories: ReadonlyArray<'general' | 'qna' | 'ideas' | 'announcements'>
    authors: ReadonlyArray<MyWorkUserFacet>
  }
}

export type MyWorkFeedDto = MyWorkIssuesPageDto | MyWorkDiscussionsPageDto
