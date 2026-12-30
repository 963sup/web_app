import type { OrganizationId } from './organization-login.value-objects'

export type BaseRepositoryPermission = 'none' | 'read' | 'triage' | 'moderate' | 'write'
const roles = ['read', 'triage', 'moderate', 'write', 'maintain', 'admin'] as const
type GrantRole = (typeof roles)[number]
export function validRole(value: unknown): value is GrantRole {
  return roles.some((r) => r === value)
}
export const restrictions = ['delete', 'transfer', 'visibility', 'outside', 'actions']
type Allocation = { kind: 'team' | 'user'; target: string; role: GrantRole; membership: string }
export type Organization = {
  org: OrganizationId
  name: string
  owners: number
  allocations?: Array<Allocation>
  limits?: Array<string>
  governanceRevision?: number
  readIssues?: boolean
  discussionRepositoryId?: string
  basePermission?: BaseRepositoryPermission
}
export function isBaseRepositoryPermission(value: unknown): value is BaseRepositoryPermission {
  return (
    value === 'triage' ||
    value === 'moderate' ||
    value === 'none' ||
    value === 'read' ||
    value === 'write'
  )
}
export function create(org: OrganizationId, value: string | undefined): Organization {
  const name = value?.trim()
  if (!name || name.length > 100) throw Error('Invalid organization')
  return { org, name, owners: 1, basePermission: 'none', readIssues: true }
}
export function setBasePermission(org: Organization, value: unknown): Organization {
  if (!isBaseRepositoryPermission(value)) throw Error('Invalid base permission')
  return { ...org, basePermission: value }
}
