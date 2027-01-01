import { businessAccess } from '../../src/modules/authorization/server'
import { snapshotReader } from '../../src/shared/primitives/snapshot'
import { expect, test, vi } from 'vitest'
import {
  authority,
  canGrantAccount,
  encodeSubject,
  evaluate,
  repositoryActions,
  requireOwner,
  retainsGrant,
} from '../../src/modules/authorization/policy'
import type { EnterpriseScope, MembershipReader } from '../../src/modules/membership/contracts'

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

test('grant and transfer reject owners, outsiders under restrictions and obsolete team scopes', async () => {
  const owner = { kind: 'organization' as const, scope: 'gamma' }
  const rights = await org('gamma', link)
  expect(await canGrantAccount(membership, owner, actor, false)).toBe(false)
  expect(await canGrantAccount(membership, { ...owner, scope: 'alpha' }, actor, false)).toBe(true)
  expect(await canGrantAccount(membership, { ...owner, scope: 'beta' }, actor, true)).toBe(false)
  expect(await canGrantAccount(membership, { kind: 'personal', scope: actor }, actor, true)).toBe(
    false,
  )
  for (const id of [link, crypto.randomUUID()]) {
    const subject = encodeSubject({ kind: 'enterprise', team: 'ops', affiliation: id })
    expect(await retainsGrant(membership, owner, rights, { subject, level: 'read' })).toBe(
      id === link,
    )
    expect(await retainsGrant(membership, owner, rights, { subject, level: 'admin' })).toBe(false)
  }
  for (const subject of [
    encodeSubject({ kind: 'team', org: 'alpha', team: 'ops' }),
    encodeSubject({ kind: 'user', account: actor }),
  ]) {
    expect(await retainsGrant(membership, owner, rights, { subject, level: 'read' })).toBe(false)
  }
})
test('archiving disables privileged controls in both command decisions and UI', async () => {
  const rights = await org('beta', link)
  for (const archived of [true, false]) {
    const result = evaluate({ visibility: { kind: 'private' }, archived }, rights, [])
    const actions = repositoryActions('organization', rights, {
      ...result,
      archived,
      affiliated: true,
      visibility: 'private',
      allowInternalRepositories: true,
    })
    expect(actions.canTransfer).toBe(!archived)
    expect(actions.canManageAccess).toBe(!archived)
    expect(result.controls.actions).toBe(!archived)
    expect(result.controls.outside).toBe(false)
  }
})

test('transaction readers coalesce concurrent lookups and isolate tenant and transaction keys', async () => {
  let calls = 0
  const reader = () =>
    snapshotReader(
      (id) => {
        calls++
        return Promise.resolve({ id, data: () => ({}) })
      },
      (id) => id,
    )
  const first = reader()
  const results = await Promise.all([first.get('alpha'), first.get('alpha'), first.get('beta')])
  expect(results).toEqual(['alpha', 'alpha', 'beta'])
  expect(calls).toBe(2)
  first.set('alpha', undefined)
  expect(await first.get('alpha')).toBeUndefined()
  expect(await reader().get('alpha')).toBe('alpha')
  expect(calls).toBe(3)
})

test('approval reads are scoped to one transaction and only matching teams', async () => {
  const version = vi.fn().mockResolvedValue('ops@1')
  const read = vi.fn().mockResolvedValue({
    revision: 1,
    items: ['leave.approve', 'timesheet.approve'].map((permission) => ({
      kind: 'team',
      subject: 'ops@1',
      scope: 'ops@1',
      permission,
    })),
  })
  const teams = {
    assignments: () => Promise.resolve(['ops', 'other'].map((team) => ({ team, role: 'member' }))),
    all: () => Promise.resolve([]),
    version,
  }
  const open = (scope: string) =>
    businessAccess(
      scope,
      actor,
      membership,
      teams,
      { read, save: vi.fn() },
      () => Promise.resolve(true),
      (id) => Promise.resolve(id),
    )
  await open('beta')
  await expect(open('outside')).rejects.toThrow('Denied')
  expect(read).not.toHaveBeenCalled()
  const rights = await open('alpha')
  expect(rights.can('leave.approve', ['ops@1'])).toBe(true)
  expect(rights.can('timesheet.approve', ['ops@1'])).toBe(true)
  expect(version).toHaveBeenCalledExactlyOnceWith('ops')
  version.mockResolvedValue('ops@2')
  expect((await open('alpha')).any('leave.approve')).toBe(false)
  expect(version).toHaveBeenCalledTimes(2)
  expect(read).toHaveBeenCalledTimes(2)
})
