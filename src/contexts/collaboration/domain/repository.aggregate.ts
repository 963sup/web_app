import { repositoryName } from './repository-name.vo'

export type Level = 'read' | 'write'
export type Repository = {
  readonly repositoryId: string
  owner: string
  name: string
  description: string
  internal?: string
}
export type Grant = { owner: string; name: string; subject: string; level: Level }
export function createRepository(owner: string, name: string, repositoryId: string): Repository {
  return { repositoryId, owner, name: repositoryName(name), description: '' }
}
export function permission(admin: boolean, levels: ReadonlyArray<Level>) {
  if (admin) return 'admin'
  if (levels.includes('write')) return 'write'
  return levels.includes('read') ? 'read' : null
}
export function edit(
  record: Repository,
  level: ReturnType<typeof permission>,
  description?: string,
) {
  if (
    (level !== 'admin' && level !== 'write') ||
    typeof description !== 'string' ||
    description.length > 500
  )
    throw Error('Denied')
  return { ...record, description: description.trim() }
}

export function internalRead(
  internal: string | undefined,
  link: string | undefined,
  member: boolean,
) {
  return Boolean(internal && internal === link && member)
}
