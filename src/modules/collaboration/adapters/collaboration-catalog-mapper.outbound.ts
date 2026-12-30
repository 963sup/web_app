import { repositoryId } from '../../../shared/kernel/repository-id'
import { invariant, uuidV4 } from '../../../shared/primitives/values'
import { repositoryName } from '../domain/collaboration-repository-name.value-objects'
import { repositoryOwner } from '../domain/collaboration-owner.value-objects'
import { decodeSubject, encodeSubject } from '../domain/collaboration-grant-subject.value-objects'
import { visibility } from '../domain/collaboration-visibility.value-objects'
import { isLevel } from '../domain/collaboration-repository.aggregates'
import type { Grant, Repository } from '../domain/collaboration-repository.aggregates'

function identity(row: Record<string, unknown>) {
  invariant(typeof row.owner === 'string' && typeof row.name === 'string')
  const [kind, scope] = row.owner.split(':')
  const owner = repositoryOwner(kind, scope).key
  const name = repositoryName(row.name)
  invariant(owner === row.owner && name === row.name)
  return { owner, name }
}
export function restoreRepository(id: string, row: Record<string, unknown>): Repository {
  const { owner, name } = identity(row)
  invariant(
    id === owner + ':' + name &&
      typeof row.description === 'string' &&
      row.description.length <= 500,
  )
  const legacy = 'legacy:' + id
  const rid = row.repositoryId === undefined ? legacy : row.repositoryId
  invariant(typeof rid === 'string' && (rid === legacy || uuidV4(rid) === rid))
  invariant(
    row.internal === undefined ||
      (typeof row.internal === 'string' && owner.startsWith('organization:')),
  )
  const ownershipRevision = row.ownershipRevision ?? 0
  invariant(
    typeof ownershipRevision === 'number' &&
      Number.isSafeInteger(ownershipRevision) &&
      ownershipRevision >= 0,
  )
  const revision = row.revision ?? 0
  invariant(typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0)
  invariant(row.archived === undefined || typeof row.archived === 'boolean')
  return {
    owner,
    name,
    repositoryId: repositoryId(rid),
    description: row.description,
    visibility: visibility(row.internal),
    revision,
    ownershipRevision,
    archived: row.archived === true,
  }
}
export function restoreGrant(id: string, row: Record<string, unknown>): Grant {
  const { owner, name } = identity(row)
  invariant(
    typeof row.subject === 'string' &&
      isLevel(row.level) &&
      (owner.startsWith('organization:') || row.level === 'read' || row.level === 'write'),
  )
  const s = decodeSubject(row.subject)
  const subject = encodeSubject(s)
  invariant(
    id === owner + ':' + name + ':' + subject &&
      row.repository === owner + ':' + name &&
      row.scopedSubject === owner + ':' + subject,
  )
  invariant(
    s.kind === 'user' ||
      (s.kind === 'team' ? owner === 'organization:' + s.org : owner.startsWith('organization:')),
  )
  return { owner, name, subject, level: row.level }
}
