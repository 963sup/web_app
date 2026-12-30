import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type IssueActivityEvent = Readonly<{
  eventId: string
  type:
    | 'issues.created'
    | 'issues.commented'
    | 'issues.state-changed'
    | 'issues.assigned'
    | 'issues.relation-changed'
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
  threadAuthor?: string
  participantIds: ReadonlyArray<string>
  summary: string
  occurredAt: number
  previousState?: 'open' | 'closed'
  issueState?: 'open' | 'closed'
  issueCreatedAt?: number
}>
