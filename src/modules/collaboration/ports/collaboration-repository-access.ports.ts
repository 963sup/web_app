import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type AccessibleRepository = {
  repositoryId: RepositoryId
  ownerKind: 'personal' | 'organization'
  ownerId: string
  owner: string
  name: string
  permission: 'read' | 'write' | 'admin'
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
  permission: 'read' | 'write' | 'admin'
  archived?: boolean
}>

export type RepositoryAssigneeEligibility = (
  kind: 'personal' | 'organization',
  ownerId: string,
  name: string,
  targetAccountId: string,
) => Promise<boolean>
