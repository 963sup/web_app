import { account, repositoryOwner } from '../domain/owner.vo'
import { createRepository, edit } from '../domain/repository.aggregate'
import { repositoryName } from '../domain/repository-name.vo'
import { authority, directory, view } from './repository.query'
import type { Catalog } from '../domain/repository.repository'
import type { OrganizationAccess } from '../../organization/contracts/access.query.contract'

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
) {
  const { action, kind, ownerId = '', target = '', level } = input
  if (action === 'shared')
    return (await repo.assigned('user:' + actor)).map((g) => ({
      owner: g.owner,
      name: g.name,
      permission: g.level,
    }))
  const identity = repositoryOwner(kind, kind === 'organization' ? access.scope(ownerId) : ownerId)
  const { scope, key: owner } = identity
  const rights = await authority(access, actor, identity)
  if (action === 'list') return directory(repo, owner, rights)
  const name = repositoryName(input.name ?? '')
  if (action === 'create') {
    if (!rights.admin || (await repo.load(owner, name))) throw Error('Denied')
    repo.save(createRepository(owner, name))
    return { owner, name }
  }
  if (action === 'view' || action === 'edit') {
    const result = await view(repo, owner, name, rights)
    if (action === 'view') return result
    const record = edit(
      { owner, name, description: result.description },
      result.permission,
      input.description,
    )
    repo.save(record)
    return record
  }
  if (!rights.admin || !(await repo.load(owner, name))) throw Error('Denied')
  if (action === 'access') {
    const grants = await repo.grants(owner, name)
    return Promise.all(
      grants.map(async (g) => {
        const [type, id, team] = g.subject.split(':')
        const outside =
          type === 'user' && kind === 'organization' && !(await access.role(scope, id))
        return {
          type: outside ? 'outside' : type,
          target: type === 'team' ? team : id,
          level: g.level,
        }
      }),
    )
  }
  let subject: string
  if (action === 'team' || action === 'unteam') {
    if (kind !== 'organization') throw Error('Invalid scope')
    const team = await access.team(scope, target)
    if (!team) throw Error('Unknown team')
    subject = 'team:' + scope + ':' + team
  } else if (action === 'grant' || action === 'revoke') {
    subject = 'user:' + account(target)
    if (
      action === 'grant' &&
      (target === actor ||
        !(await eligible(target)) ||
        (kind === 'organization' && (await access.role(scope, target)) === 'owner'))
    )
      throw Error('Denied')
  } else throw Error('Unknown operation')
  if (action === 'revoke' || action === 'unteam') repo.revoke(owner, name, subject)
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
  const subject = type === 'team' ? 'team:' + org + ':' + id : 'user:' + id
  const grants = await repo.assigned(subject, 'organization:' + org)
  return () => {
    for (const grant of grants) repo.revoke(grant.owner, grant.name, subject)
  }
}
