import type { RepositoryId } from '../../../shared/kernel/repository-id'
import type { Issue, IssueComment } from './issue.aggregate'

export type IssueStore = {
  list: (repositoryId: RepositoryId) => Promise<Array<Issue>>
  byNumber: (repositoryId: RepositoryId, number: number) => Promise<Issue | undefined>
  save: (issue: Issue) => void
  comments: (issueId: string) => Promise<Array<IssueComment>>
  addComment: (comment: IssueComment) => void
}
