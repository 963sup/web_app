import { repositoryId } from '../../../shared/kernel/repository-id'
import type { RepositoryId } from '../../../shared/kernel/repository-id'
import type { SubjectKey } from './collaboration-grant-subject.value-objects'
import type { Visibility } from './collaboration-visibility.value-objects'
import { repositoryName } from './collaboration-repository-name.value-objects'

const roles = ['read', 'triage', 'moderate', 'write', 'maintain', 'admin'] as const
export type Level = (typeof roles)[number]
export function grantLevels(kind: 'personal' | 'organization'): ReadonlyArray<Level> {
  return kind === 'organization' ? roles : ['read', 'write']
}
export function isLevel(v: unknown): v is Level {
  return roles.some((r) => r === v)
}
export function capabilities(levels: ReadonlyArray<Level>) {
  const has = (...values: Array<Level>) => values.some((r) => levels.includes(r))
  const admin = has('admin'),
    maintain = admin || has('maintain'),
    write = maintain || has('write'),
    moderate = has('moderate')
  return {
    admin,
    maintain,
    write,
    moderate: moderate || maintain,
    editIssue: moderate || write,
    triage: write || moderate || has('triage'),
  }
}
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
export function permission(admin: boolean, levels: ReadonlyArray<Level>): Level | null {
  // Display label only. Authorization uses the complete set of capabilities.
  const a = capabilities(levels)
  if (admin || a.admin) return 'admin'
  if (a.maintain) return 'maintain'
  if (a.write) return 'write'
  if (a.moderate) return 'moderate'
  if (a.triage) return 'triage'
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

export function internalRead(
  internal: string | undefined,
  link: string | undefined,
  member: boolean,
  allowInternal = true,
) {
  return Boolean(allowInternal && internal && internal === link && member)
}
