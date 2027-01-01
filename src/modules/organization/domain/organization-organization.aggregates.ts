import type { OrganizationId } from './organization-login.value-objects'

import { baseOptions } from '../../../shared/kernel/repository-permission'
import type { BasePermission } from '../../../shared/kernel/repository-permission'
import type { OrganizationSettings } from '../../membership/contracts'

export const restrictions = ['delete', 'transfer', 'visibility', 'outside', 'actions']
export type Organization = OrganizationSettings & {
  org: OrganizationId
  name: string
  owners: number
  governanceRevision?: number
  discussionRepositoryId?: string
}
export function isBaseRepositoryPermission(value: unknown): value is BasePermission {
  return baseOptions.some((option) => option === value)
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
