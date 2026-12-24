import { login } from '../domain/organization-login.value-objects'
import type { Registry } from '../domain/organization-organization.repositories'

export async function directory(
  repo: Registry,
  actor: string,
  op: 'mine' | 'inbox' | 'members' | 'sent',
  scope: string,
  cursor: string,
) {
  if (typeof cursor !== 'string' || cursor.length > 80 || cursor.includes('/'))
    throw Error('Invalid cursor')
  if (op === 'mine') return repo.list('userId', actor, cursor)
  if (op === 'inbox') return repo.invites('target', actor, cursor)

  const org = login(scope)
  const self = await repo.member(org, actor)
  if (!self) throw Error('Denied')
  if (op === 'members') return repo.list('org', org, cursor)
  if (self.role !== 'owner') throw Error('Denied')
  return repo.invites('org', org, cursor)
}
