import type { OrganizationId } from './organization-login.value-objects'

export type Organization = { org: OrganizationId; name: string; owners: number }
export function create(org: OrganizationId, value: string | undefined): Organization {
  const name = value?.trim()
  if (!name || name.length > 100) throw Error('Invalid organization')
  return { org, name, owners: 1 }
}
