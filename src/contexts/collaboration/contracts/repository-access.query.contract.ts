export type RepositoryAccess = (
  org: string,
  name: string,
) => Promise<{ repositoryId: string; permission: 'read' | 'write' | 'admin' }>
