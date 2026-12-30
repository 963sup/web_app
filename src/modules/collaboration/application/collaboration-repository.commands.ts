import { decodeSubject, encodeSubject } from '../domain/collaboration-grant-subject.value-objects'
import type { EnterpriseScope } from '../../enterprise/ports/enterprise-scope.ports'
import { visibility } from '../domain/collaboration-visibility.value-objects'
import { repositoryOwner } from '../domain/collaboration-owner.value-objects'
import {
  archiveRepository,
  assertNotArchived,
  createRepository,
  edit,
  isLevel,
  transferRepository,
  unarchiveRepository,
} from '../domain/collaboration-repository.aggregates'
import { repositoryName } from '../domain/collaboration-repository-name.value-objects'
import { authority, directory, view } from './collaboration-repository.queries'
import type { Catalog } from '../domain/collaboration-repository.repositories'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'

export type RepositoryInput = {
  kind?: string
  ownerId?: string
  name?: string
  target?: string
  action?: string
  level?: string
  revision?: number
  confirmed?: boolean
  repositoryId?: string
  description?: string
  targetKind?: string
  targetOwnerId?: string
}
export async function repository(
  repo: Catalog,
  access: OrganizationAccess,
  actor: string,
  input: RepositoryInput,
  eligible: (id: string) => Promise<boolean>,
  enterprise: EnterpriseScope,
) {
  const { action, kind, ownerId = '', target = '', level } = input
  if (action === 'shared')
    return (await repo.assigned(encodeSubject({ kind: 'user', account: actor }))).map((g) => ({
      owner: g.owner,
      name: g.name,
      permission: g.level,
    }))
  const identity = repositoryOwner(kind, kind === 'organization' ? access.scope(ownerId) : ownerId)
  const { scope, key: owner } = identity
  const rights = await authority(access, actor, enterprise, identity)
  if (action === 'list') return directory(repo, owner, rights)
  const name = repositoryName(input.name ?? '')
  if (action === 'create') {
    if (!rights.admin || (await repo.load(owner, name))) throw Error('Denied')
    repo.save(createRepository(owner, name, crypto.randomUUID()))
    return { owner, name }
  }
  if (action === 'view' || action === 'edit') {
    const result = await view(repo, owner, name, rights)
    if (action === 'view') return result
    const current = await repo.load(owner, name)
    if (!current) throw Error('Denied')
    const record = edit(current, result.abilities.maintain, input.description)
    repo.save(record)
    return { owner, name, description: record.description }
  }
  const detail = await view(repo, owner, name, rights)
  if (!detail.abilities.admin) throw Error('Denied')
  const record = await repo.load(owner, name)
  if (!record) throw Error('Denied')
  if (
    (action === 'transfer' && !detail.controls.transfer) ||
    (action === 'visibility' && !detail.controls.visibility)
  )
    throw Error('Denied')
  if (action === 'archive') {
    repo.save(archiveRepository(record))
    return { owner, name, archived: true }
  }
  if (action === 'unarchive') {
    repo.save(unarchiveRepository(record))
    return { owner, name, archived: false }
  }
  if (action === 'access') {
    const grants = await repo.grants(owner, name)
    return Promise.all(
      grants
        .map((g) => ({ ...g, subject: decodeSubject(g.subject) }))
        .filter((g) => g.subject.kind !== 'enterprise' || g.subject.affiliation === rights.link)
        .map(async (g) => {
          const s = g.subject
          const outside =
            s.kind === 'user' && kind === 'organization' && !(await access.role(scope, s.account))
          return {
            type: outside ? 'outside' : s.kind,
            target: s.kind === 'user' ? s.account : s.team,
            level: g.level,
          }
        }),
    )
  }
  assertNotArchived(record)
  if (action === 'transfer') {
    const nextKind = input.targetKind
    const nextOwnerRaw = input.targetOwnerId ?? ''
    const nextIdentity = repositoryOwner(
      nextKind,
      nextKind === 'organization' ? access.scope(nextOwnerRaw) : nextOwnerRaw,
    )
    if (nextIdentity.key === owner) throw Error('Same owner')
    const nextRights = await authority(access, actor, enterprise, nextIdentity)
    if (!nextRights.admin) throw Error('Denied')
    if (await repo.load(nextIdentity.key, name)) throw Error('Already exists')
    const keepInternal =
      record.visibility.kind === 'internal' &&
      nextKind === 'organization' &&
      Boolean(nextRights.link) &&
      nextRights.link === record.visibility.affiliationId &&
      nextRights.policy.allowInternalRepositories
    const nextVisibility = keepInternal ? record.visibility : visibility(undefined)
    const moved = transferRepository(record, nextIdentity.key, nextVisibility)
    const existingGrants = await repo.grants(owner, name)
    const keep: Array<(typeof existingGrants)[number]> = []
    for (const g of existingGrants) {
      const decoded = decodeSubject(g.subject)
      let compatible = false
      if (decoded.kind === 'user') {
        if (nextKind === 'personal') {
          compatible = decoded.account !== nextIdentity.scope
        } else {
          const targetRole = await access.role(nextIdentity.scope, decoded.account)
          compatible =
            targetRole !== 'owner' &&
            (Boolean(targetRole) || nextRights.policy.allowOutsideCollaborators)
        }
      } else if (decoded.kind === 'enterprise') {
        compatible = nextKind === 'organization' && decoded.affiliation === nextRights.link
      }
      if (
        compatible &&
        (nextKind === 'organization'
          ? g.level !== 'admin'
          : g.level === 'read' || g.level === 'write')
      )
        keep.push(g)
    }
    for (const g of existingGrants) repo.revoke(owner, name, g.subject)
    for (const g of keep) {
      repo.grant({ ...g, owner: nextIdentity.key })
    }
    repo.save(moved)
    repo.delete(owner, name)
    return { owner: nextIdentity.key, name, repositoryId: moved.repositoryId }
  }
  if (action === 'visibility') {
    if (
      kind !== 'organization' ||
      (target !== 'internal' && target !== 'private') ||
      (target === 'internal' && (!rights.link || !rights.policy.allowInternalRepositories))
    )
      throw Error('Denied')
    repo.save({
      ...record,
      visibility: visibility(target === 'internal' ? rights.link : undefined),
    })
    return { owner, name }
  }
  let subject: ReturnType<typeof encodeSubject>
  if (action === 'enterpriseTeam' || action === 'unenterprise') {
    if (!rights.link) throw Error('Not affiliated')
    const team = await enterprise.team(scope, target)
    if (!team) throw Error('Unknown enterprise team')
    subject = encodeSubject({ kind: 'enterprise', affiliation: rights.link, team })
  } else if (action === 'team' || action === 'unteam') {
    if (kind !== 'organization') throw Error('Invalid scope')
    const team = await access.team(scope, target)
    if (!team) throw Error('Unknown team')
    subject = encodeSubject({ kind: 'team', org: scope, team })
  } else if (action === 'grant' || action === 'revoke') {
    subject = encodeSubject({ kind: 'user', account: target })
    if (action === 'grant') {
      const targetOrgRole = kind === 'organization' ? await access.role(scope, target) : null
      if (
        target === actor ||
        !(await eligible(target)) ||
        targetOrgRole === 'owner' ||
        (kind === 'organization' && !targetOrgRole && !detail.controls.outside)
      )
        throw Error('Denied')
    }
  } else throw Error('Unknown operation')
  const previous = (await repo.matching(owner, name, [subject])).at(0)?.level
  const removing = action === 'revoke' || action === 'unteam' || action === 'unenterprise'
  const next = removing ? null : level
  if (input.revision !== detail.revision || input.repositoryId !== record.repositoryId)
    throw Error('Stale access')
  if (!rights.admin && rights.subjects.has(subject)) throw Error('Self grant')
  if (
    (next === 'admin' || previous === 'admin' || (removing && previous === 'maintain')) &&
    input.confirmed !== true
  )
    throw Error('Confirmation required')
  if (!removing) {
    if (!isLevel(level) || (kind === 'personal' && level !== 'read' && level !== 'write'))
      throw Error('Invalid level')
    repo.grant({ owner, name, subject, level })
  } else repo.revoke(owner, name, subject)
  if (previous !== (next ?? undefined)) repo.save({ ...record, revision: detail.revision + 1 })
  return {
    owner,
    name,
    repositoryId: record.repositoryId,
    subject,
    previous: previous ?? null,
    next: next ?? null,
  }
}
export async function prepareDeparture(
  repo: Catalog,
  org: string,
  type: 'team' | 'user',
  id: string,
) {
  const subject = encodeSubject(
    type === 'team' ? { kind: 'team', org, team: id } : { kind: 'user', account: id },
  )
  const grants = await repo.assigned(subject, 'organization:' + org)
  const records = await Promise.all(grants.map((grant) => repo.load(grant.owner, grant.name)))
  return () => {
    for (const record of records)
      if (record) repo.save({ ...record, revision: (record.revision ?? 0) + 1 })
    for (const grant of grants) repo.revoke(grant.owner, grant.name, subject)
  }
}
