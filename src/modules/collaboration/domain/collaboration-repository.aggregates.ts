import { repositoryId } from '../../../shared/kernel/repository-id'
import type { RepositoryId } from '../../../shared/kernel/repository-id'
import type { SubjectKey } from './collaboration-grant-subject.value-objects'
import type { Visibility } from './collaboration-visibility.value-objects'
import { repositoryName } from './collaboration-repository-name.value-objects'

export type Level = 'read' | 'write'
export type Repository = {
  readonly repositoryId: RepositoryId
  owner: string
  name: string
  description: string
  visibility: Visibility
  archived?: boolean
}
export type Grant = { owner: string; name: string; subject: SubjectKey; level: Level }
export function createRepository(owner: string, name: string, id: string): Repository {
  return {
    repositoryId: repositoryId(id),
    owner,
    name: repositoryName(name),
    description: '',
    visibility: { kind: 'private' },
    archived: false,
  }
}
export function permission(admin: boolean, levels: ReadonlyArray<Level>) {
  if (admin) return 'admin'
  if (levels.includes('write')) return 'write'
  return levels.includes('read') ? 'read' : null
}
export function assertNotArchived(record: Pick<Repository, 'archived'>) {
  if (record.archived) throw Error('Repository archived')
}
export function archiveRepository(record: Repository): Repository {
  if (record.archived) throw Error('Repository archived')
  return { ...record, archived: true }
}
export function unarchiveRepository(record: Repository): Repository {
  if (!record.archived) throw Error('Repository not archived')
  return { ...record, archived: false }
}
export function transferRepository(
  record: Repository,
  nextOwner: string,
  nextVisibility: Visibility,
): Repository {
  assertNotArchived(record)
  if (record.owner === nextOwner) throw Error('Same owner')
  return {
    ...record,
    owner: nextOwner,
    visibility: nextVisibility,
  }
}
export function edit(
  record: Repository,
  level: ReturnType<typeof permission>,
  description?: string,
) {
  assertNotArchived(record)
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
  allowInternal = true,
) {
  return Boolean(allowInternal && internal && internal === link && member)
}
