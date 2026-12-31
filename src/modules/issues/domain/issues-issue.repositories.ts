import type { RepositoryId } from '../../../shared/kernel/repository-id'
import type { Issue, IssueComment, IssueLabel, IssueReaction } from './issues-issue.aggregates'
import type { IssueDependency, IssueSublink } from './issues-issue-relation.entities'
import type { Milestone } from './issues-milestone.aggregates'

export type TrackingIssueStore = IssueStore & {
  trackingNumber: (repo: RepositoryId, id: string) => Promise<number | undefined>
  track: (repo: RepositoryId, id: string, number: number) => void
}
export type IssueStore = {
  labels: (id: RepositoryId) => Promise<Array<IssueLabel>>
  saveLabels: (id: RepositoryId, labels: Array<IssueLabel>) => void
  list: (repositoryId: RepositoryId) => Promise<Array<Issue>>
  listByRepositories: (repositoryIds: ReadonlyArray<RepositoryId>) => Promise<Array<Issue>>
  listByAuthor: (authorId: string) => Promise<Array<Issue>>
  listByAssignee: (assigneeId: string) => Promise<Array<Issue>>
  byNumber: (repositoryId: RepositoryId, number: number) => Promise<Issue | undefined>
  save: (issue: Issue) => void
  commentCounts: (ids: ReadonlyArray<string>) => Promise<Map<string, number>>
  reactions: (issueId: string) => Promise<Array<{ actor: string; kind: IssueReaction }>>
  setReaction: (issueId: string, actor: string, kind: IssueReaction, active: boolean) => void
  comments: (issueId: string) => Promise<Array<IssueComment>>
  addComment: (comment: IssueComment) => void
  listMilestones: (repositoryId: RepositoryId) => Promise<Array<Milestone>>
  milestoneByNumber: (repositoryId: RepositoryId, number: number) => Promise<Milestone | undefined>
  saveMilestone: (milestone: Milestone) => void
  deleteMilestone: (repositoryId: RepositoryId, number: number) => void
  sublinkByChild: (childIssueId: string) => Promise<IssueSublink | undefined>
  sublinksByParent: (parentIssueId: string) => Promise<Array<IssueSublink>>
  saveSublink: (link: IssueSublink) => void
  deleteSublink: (childIssueId: string) => void
  dependenciesOfBlocked: (blockedIssueId: string) => Promise<Array<IssueDependency>>
  dependenciesOfBlocking: (blockingIssueId: string) => Promise<Array<IssueDependency>>
  dependencyByPair: (
    blockedIssueId: string,
    blockingIssueId: string,
  ) => Promise<IssueDependency | undefined>
  saveDependency: (dep: IssueDependency) => void
  deleteDependency: (blockedIssueId: string, blockingIssueId: string) => void
}
