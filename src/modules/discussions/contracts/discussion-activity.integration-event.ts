import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type DiscussionActivityType =
  | 'discussions.created'
  | 'discussions.commented'
  | 'discussions.answered'

export type DiscussionActivityEvent = Readonly<{
  eventId: string
  type: DiscussionActivityType
  repositoryId: RepositoryId
  ownerKind: 'personal' | 'organization'
  ownerId: string
  ownerHandle: string
  repoName: string
  discussionNumber: number
  title: string
  actor: string
  mentionedAccountIds: ReadonlyArray<string>
  participantIds: ReadonlyArray<string>
  summary: string
  occurredAt: number
}>
