export type Organization = { org: string; name: string; owners: number }
export function create(org: string, value: string | undefined): Organization {
  const name = value?.trim()
  if (!name || name.length > 100) throw Error('Invalid organization')
  return { org, name, owners: 1 }
}
