import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type DiscussionActivityEvent = Readonly<{
  eventId: string
  type: 'discussions.created' | 'discussions.commented' | 'discussions.answered'
  repositoryId: RepositoryId
  ownerKind: 'personal' | 'organization'
  ownerId: string
  ownerHandle: string
  repoName: string
  discussionNumber: number
  title: string
  actor: string
  mentionedAccountIds: ReadonlyArray<string>
  threadAuthor?: string
  participantIds: ReadonlyArray<string>
  summary: string
  occurredAt: number
}>
