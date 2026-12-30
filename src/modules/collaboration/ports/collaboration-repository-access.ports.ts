import type { Level, capabilities } from '../domain/collaboration-repository.aggregates'
import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type AccessibleRepository = {
  repositoryId: RepositoryId
  ownerKind: 'personal' | 'organization'
  ownerId: string
  owner: string
  name: string
  permission: Level
  abilities: ReturnType<typeof capabilities>
  archived: boolean
}

export type AccessibleRepositories = () => Promise<ReadonlyArray<AccessibleRepository>>

export type AnyRepositoryAccess = (
  kind: 'personal' | 'organization',
  ownerId: string,
  name: string,
) => Promise<{
  repositoryId: RepositoryId
  owner: string
  name: string
  permission: Level
  abilities: ReturnType<typeof capabilities> & { createIssue: boolean }
  approvalScope?: string
  canApproveActions?: boolean
  archived?: boolean
}>

export type RepositoryAssigneeEligibility = (
  kind: 'personal' | 'organization',
  ownerId: string,
  name: string,
  targetAccountId: string,
) => Promise<boolean>
