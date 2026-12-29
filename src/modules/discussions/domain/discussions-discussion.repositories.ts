import type { Discussion, DiscussionComment } from './discussions-discussion.aggregates'

export type DiscussionStore = {
  list: (repositoryId: string) => Promise<Array<Discussion>>
  listByRepositories: (repositoryIds: ReadonlyArray<string>) => Promise<Array<Discussion>>
  listByAuthor: (authorId: string) => Promise<Array<Discussion>>
  byNumber: (repositoryId: string, number: number) => Promise<Discussion | null>
  save: (discussion: Discussion) => void
  comments: (discussionId: string) => Promise<Array<DiscussionComment>>
  addComment: (comment: DiscussionComment) => void
}
