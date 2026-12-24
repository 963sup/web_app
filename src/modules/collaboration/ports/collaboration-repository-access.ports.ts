import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type RepositoryAccess = (
  org: string,
  name: string,
) => Promise<{ repositoryId: RepositoryId; permission: 'read' | 'write' | 'admin' }>

export type AnyRepositoryAccess = (
  kind: 'personal' | 'organization',
  ownerId: string,
  name: string,
) => Promise<{
  repositoryId: RepositoryId
  owner: string
  name: string
  permission: 'read' | 'write' | 'admin'
}>

export type RepositoryAssigneeEligibility = (
  kind: 'personal' | 'organization',
  ownerId: string,
  name: string,
  targetAccountId: string,
) => Promise<boolean>
