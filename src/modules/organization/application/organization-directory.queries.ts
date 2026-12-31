import { login } from '../domain/organization-login.value-objects'
import type { Registry } from '../domain/organization-organization.repositories'

export async function directory(
  repo: Registry,
  actor: string,
  op: 'mine' | 'inbox' | 'members' | 'sent',
  scope: string,
  cursor: string,
  eligible: (id: string) => Promise<boolean>,
) {
  if (typeof cursor !== 'string' || cursor.length > 80 || cursor.includes('/'))
    throw Error('Invalid cursor')
  if (op === 'mine') return repo.list('userId', actor, cursor)
  const invitations = async (field: 'target' | 'org', key: string) => {
    const rows = await repo.invites(field, key, cursor)
    const now = Date.now()
    return rows.map((row) => {
      const expired = row.status === 'pending' && row.expires <= now
      const active = row.status === 'pending' && !expired
      return {
        ...row,
        expired,
        canRespond: field === 'target' && active,
        canRevoke: field === 'org' && active,
      }
    })
  }
  if (op === 'inbox') return invitations('target', actor)

  const org = login(scope)
  const self = await repo.member(org, actor)
  if (!self) throw Error('Denied')
  if (op === 'members') {
    const members = await repo.list('org', org, cursor)
    const admin = self.role === 'owner'
    const owners = admin ? ((await repo.load(org))?.owners ?? 0) : 0
    return Promise.all(
      members.map(async (member) => {
        const owner = member.role === 'owner'
        const canRemove =
          admin &&
          (!owner ||
            (owners > 1 &&
              (member.userId !== actor || (await otherActiveOwner(repo, org, actor, eligible)))))
        return {
          ...member,
          canRemove,
          roleAction: owner
            ? canRemove
              ? 'member'
              : null
            : admin && (await eligible(member.userId))
              ? 'owner'
              : null,
        }
      }),
    )
  }
  if (self.role !== 'owner') throw Error('Denied')
  return invitations('org', org)
}

export async function otherActiveOwner(
  repo: Registry,
  org: string,
  target: string,
  eligible: (id: string) => Promise<boolean>,
) {
  let hasOtherActiveOwner = false
  let memberCursor = ''
  for (;;) {
    const page = await repo.list('org', org, memberCursor)
    for (const entry of page) {
      if (entry.userId !== target && entry.role === 'owner' && (await eligible(entry.userId))) {
        hasOtherActiveOwner = true
        break
      }
    }
    if (hasOtherActiveOwner || page.length < 25) break
    memberCursor = org + '_' + page[24].userId
  }
  return hasOtherActiveOwner
}
