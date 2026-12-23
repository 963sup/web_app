import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type RepositoryAccess = (
  org: string,
  name: string,
) => Promise<{ repositoryId: RepositoryId; permission: 'read' | 'write' | 'admin' }>
