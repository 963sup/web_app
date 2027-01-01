import type { Level, SubjectKey } from '../../authorization/policy'
import { repositoryId } from '../../../shared/kernel/repository-id'
import type { RepositoryId } from '../../../shared/kernel/repository-id'
import type { Visibility } from './collaboration-visibility.value-objects'
import { repositoryName } from './collaboration-repository-name.value-objects'

export type Repository = {
  readonly repositoryId: RepositoryId
  owner: string
  name: string
  description: string
  visibility: Visibility
  archived?: boolean
  ownershipRevision?: number
  revision?: number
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
    ownershipRevision: (record.ownershipRevision ?? 0) + 1,
    revision: (record.revision ?? 0) + 1,
    visibility: nextVisibility,
  }
}
export function edit(record: Repository, canMaintain: boolean, description?: string) {
  assertNotArchived(record)
  if (!canMaintain || typeof description !== 'string' || description.length > 500)
    throw Error('Denied')
  return { ...record, description: description.trim() }
}
