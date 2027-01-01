import { expect, test } from 'vitest'
import { authority, evaluate, requireOwner } from '../../src/modules/authorization/policy'
import type { MembershipReader } from '../../src/modules/membership/contracts'
import type { EnterpriseScope } from '../../src/modules/enterprise/contracts'

const actor = crypto.randomUUID(),
  link = crypto.randomUUID()
const membership: MembershipReader = {
  scope: (id) => id,
  organizations: () => Promise.resolve(['alpha']),
  team: () => Promise.resolve(null),
  teams: () => Promise.resolve(['ops']),
  role: (org) => Promise.resolve(org === 'alpha' ? 'member' : org === 'beta' ? 'owner' : null),
  membership: () => Promise.resolve('current'),
  settings: () =>
    Promise.resolve({
      basePermission: 'write',
      allocations: [
        { kind: 'user', target: actor, role: 'admin', membership: 'prior' },
        { kind: 'user', target: crypto.randomUUID(), role: 'admin', membership: 'current' },
      ],
    }),
}
function enterprise(id: string | null): EnterpriseScope {
  return {
    peers: () => Promise.resolve([]),
    team: () => Promise.resolve(null),
    resolve: () =>
      Promise.resolve(
        id
          ? {
              link: id,
              member: true,
              teams: ['ops'],
              policy: {
                allowInternalRepositories: true,
                allowOutsideCollaborators: false,
                maxBasePermission: 'read',
              },
            }
          : null,
      ),
  }
}
const org = (scope: string, id: string | null) =>
  authority(membership, actor, enterprise(id), { kind: 'organization', scope })

test('ownership and identically named teams stay scoped, stale and unrelated allocations do not apply', async () => {
  await requireOwner(membership, 'beta', actor)
  await expect(requireOwner(membership, 'alpha', actor)).rejects.toThrow('Denied')
  const rights = await org('alpha', link)
  expect(rights.admin).toBe(false)
  expect(rights.sources).toEqual([])
  expect([...rights.subjects]).toContain('team:alpha:ops')
  expect([...rights.subjects]).not.toContain('team:beta:ops')
  expect(evaluate({ visibility: { kind: 'private' } }, rights, []).level).toBe('read')
})
test('detach and reattach invalidate both enterprise team grants and internal visibility', async () => {
  const record = { visibility: { kind: 'internal' as const, affiliationId: link } }
  for (const id of [link, null, crypto.randomUUID()]) {
    const rights = await org('gamma', id)
    expect([...rights.subjects].some((subject) => subject === 'enterprise:' + link + ':ops')).toBe(
      id === link,
    )
    expect(evaluate(record, rights, []).level).toBe(id === link ? 'read' : null)
  }
})
test('personal namespace ignores organization ownership and enterprise affiliation', async () => {
  const rights = await authority(membership, actor, enterprise(link), {
    kind: 'personal',
    scope: crypto.randomUUID(),
  })
  expect([...rights.subjects]).toEqual(['user:' + actor])
  expect(evaluate({ visibility: { kind: 'private' } }, rights, []).level).toBeNull()
})

test('reusing grant inputs cannot carry admin privileges across owners', async () => {
  const grants = ['read' as const]
  const record = { visibility: { kind: 'private' as const } }
  expect(evaluate(record, await org('beta', null), grants).level).toBe('admin')
  expect(evaluate(record, await org('gamma', null), grants).level).toBe('read')
  expect(grants).toEqual(['read'])
})
