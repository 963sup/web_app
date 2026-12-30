import type { OrganizationId } from './organization-login.value-objects'

export type BaseRepositoryPermission = 'none' | 'read' | 'write'
export type Organization = {
  org: OrganizationId
  name: string
  owners: number
  discussionRepositoryId?: string
  basePermission?: BaseRepositoryPermission
}
export function isBaseRepositoryPermission(value: unknown): value is BaseRepositoryPermission {
  return value === 'none' || value === 'read' || value === 'write'
}
export function create(org: OrganizationId, value: string | undefined): Organization {
  const name = value?.trim()
  if (!name || name.length > 100) throw Error('Invalid organization')
  return { org, name, owners: 1, basePermission: 'none' }
}
export function setBasePermission(org: Organization, value: unknown): Organization {
  if (!isBaseRepositoryPermission(value)) throw Error('Invalid base permission')
  return { ...org, basePermission: value }
}
