import { decodeSubject, encodeSubject } from '../domain/collaboration-grant-subject.value-objects'
import type { EnterpriseScope } from '../../enterprise/application/enterprise-scope.ports'
import { visibility } from '../domain/collaboration-visibility.value-objects'
import { repositoryOwner } from '../domain/collaboration-owner.value-objects'
import { createRepository, edit } from '../domain/collaboration-repository.aggregates'
import { repositoryName } from '../domain/collaboration-repository-name.value-objects'
import { authority, directory, view } from './collaboration-repository.queries'
import type { Catalog } from '../domain/collaboration-repository.repositories'
import type { OrganizationAccess } from '../../organization/application/organization-access.ports'

export type RepositoryInput = {
  kind?: string
  ownerId?: string
  name?: string
  target?: string
  action?: string
  level?: string
  description?: string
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
    const record = edit(
      {
        owner,
        name,
        description: result.description,
        repositoryId: result.repositoryId,
        visibility: visibility(result.visibility === 'internal' ? rights.link : undefined),
      },
      result.permission,
      input.description,
    )
    repo.save(record)
    return { owner, name, description: record.description }
  }
  const record = rights.admin ? await repo.load(owner, name) : null
  if (!record) throw Error('Denied')
  if (action === 'visibility') {
    if (
      kind !== 'organization' ||
      (target !== 'internal' && target !== 'private') ||
      (target === 'internal' && !rights.link)
    )
      throw Error('Denied')
    repo.save({
      ...record,
      visibility: visibility(target === 'internal' ? rights.link : undefined),
    })
    return { owner, name }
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
    if (
      action === 'grant' &&
      (target === actor ||
        !(await eligible(target)) ||
        (kind === 'organization' && (await access.role(scope, target)) === 'owner'))
    )
      throw Error('Denied')
  } else throw Error('Unknown operation')
  if (action === 'revoke' || action === 'unteam' || action === 'unenterprise')
    repo.revoke(owner, name, subject)
  else {
    if (level !== 'read' && level !== 'write') throw Error('Invalid level')
    repo.grant({ owner, name, subject, level })
  }
  return { owner, name }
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
  return () => {
    for (const grant of grants) repo.revoke(grant.owner, grant.name, subject)
  }
}
