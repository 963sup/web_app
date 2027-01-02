import type { Level, capabilities } from '../domain/authorization-repository-permission.policies'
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

export type RepositoryAuthorization = (
  kind: 'personal' | 'organization',
  ownerId: string,
  name: string,
) => Promise<AuthorizedRepository>

export type AuthorizedRepository = {
  repositoryId: RepositoryId
  owner: string
  name: string
  permission: Level
  abilities: ReturnType<typeof capabilities> & { createIssue: boolean }
  approvalScope?: string
  canApproveActions?: boolean
  archived?: boolean
}

export type RepositoryAssigneeEligibility = (
  kind: 'personal' | 'organization',
  ownerId: string,
  name: string,
  targetAccountId: string,
) => Promise<boolean>
