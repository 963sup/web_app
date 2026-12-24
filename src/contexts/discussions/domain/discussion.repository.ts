import type { Discussion, DiscussionComment } from './discussion.aggregate'

export type DiscussionStore = {
  list: (repositoryId: string) => Promise<Array<Discussion>>
  byNumber: (repositoryId: string, number: number) => Promise<Discussion | null>
  save: (discussion: Discussion) => void
  comments: (discussionId: string) => Promise<Array<DiscussionComment>>
  addComment: (comment: DiscussionComment) => void
}
