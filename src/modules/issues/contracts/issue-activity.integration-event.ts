import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type IssueActivityType =
  | 'issues.created'
  | 'issues.assigned'
  | 'issues.commented'
  | 'issues.state-changed'
  | 'issues.relation-changed'

export type IssueActivityEvent = Readonly<{
  eventId: string
  type: IssueActivityType
  repositoryId: RepositoryId
  ownerKind: 'personal' | 'organization'
  ownerId: string
  ownerHandle: string
  repoName: string
  issueNumber: number
  title: string
  actor: string
  assignees: ReadonlyArray<string>
  mentionedAccountIds: ReadonlyArray<string>
  participantIds: ReadonlyArray<string>
  summary: string
  occurredAt: number
}>
