import { repositoryId } from '../../../../shared/kernel/repository-id'
import { invariant, uuidV4 } from '../../../../shared/primitives/values'
import { repositoryName } from '../../domain/repository-name.vo'
import { repositoryOwner } from '../../domain/owner.vo'
import { decodeSubject, encodeSubject } from '../../domain/grant-subject.vo'
import { visibility } from '../../domain/visibility.vo'
import type { Grant, Repository } from '../../domain/repository.aggregate'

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
  return {
    owner,
    name,
    repositoryId: repositoryId(rid),
    description: row.description,
    visibility: visibility(row.internal),
  }
}
export function restoreGrant(id: string, row: Record<string, unknown>): Grant {
  const { owner, name } = identity(row)
  invariant(typeof row.subject === 'string' && (row.level === 'read' || row.level === 'write'))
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
