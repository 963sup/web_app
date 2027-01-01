import { ancestry, permits } from '../../src/modules/team/domain/team-organization.aggregates'
import { manageTeam } from '../../src/modules/team/domain/team-organization.services'
import { expect, test } from 'vitest'
import { login } from '../../src/modules/organization/domain/organization-login.value-objects'
import { transition } from '../../src/modules/organization/domain/organization-membership.aggregates'
import { respond } from '../../src/modules/organization/domain/organization-invitation.aggregates'
import {
  create as createOrg,
  setBasePermission,
} from '../../src/modules/organization/domain/organization-organization.aggregates'
import { govern } from '../../src/modules/organization/application/organization-govern.commands'
import type { Registry } from '../../src/modules/organization/domain/organization-organization.repositories'

test('canonical namespace and owner conservation', () => {
  expect(login('Team-1')).toBe('team-1')
  for (const bad of ['', 'a/b', '-abc', 'a--b', 'a-', 'a'.repeat(40)])
    expect(() => login(bad)).toThrow()
  for (const next of ['member', 'remove'] as const) {
    expect(() => transition('owner', 'owner', next, 1)).toThrow()
    expect(transition('owner', 'owner', next, 2)).toBe(1)
  }
  expect(() => transition('member', 'member', 'owner', 1)).toThrow()
  expect(transition('owner', 'member', 'owner', 1)).toBe(2)
})
test('only named recipient before expiry, terminal states cannot grant again', () => {
  const invite = { target: 'a', expires: 100, status: 'pending' as const }
  expect(respond(invite, 'a', 99, 'accept')).toBe('accepted')
  for (const now of [100, 101]) expect(() => respond(invite, 'a', now, 'accept')).toThrow()
  expect(() => respond(invite, 'b', 99, 'accept')).toThrow()
  for (const status of ['declined', 'revoked'] as const)
    expect(() => respond({ ...invite, status }, 'a', 99, 'accept')).toThrow()
})

test('organization basePermission accepts only none, read, or write', () => {
  const org = createOrg(login('acme'), 'Acme')
  expect(org.basePermission).toBe('none')
  expect(setBasePermission(org, 'read').basePermission).toBe('read')
  expect(setBasePermission(org, 'write').basePermission).toBe('write')
  expect(() => setBasePermission(org, 'admin')).toThrow('Invalid base permission')
})

test('organization blocks removing the sole active owner when co-owner is suspended', async () => {
  const alice = '11111111-1111-4111-8111-111111111111'
  const bob = '22222222-2222-4222-8222-222222222222'
  const org = login('acme')
  const record = { ...createOrg(org, 'Acme'), owners: 2 }
  const members = [
    { org, userId: alice, revision: 'r1', role: 'owner' as const },
    { org, userId: bob, revision: 'r2', role: 'owner' as const },
  ]
  const repo: Registry = {
    ancestry,
    permits,
    manageTeam,
    load: () => Promise.resolve(record),
    save: () => {},
    member: (_org, userId) => Promise.resolve(members.find((m) => m.userId === userId)),
    join: () => {},
    remove: () => {
      throw Error('should not remove')
    },
    invitation: () => Promise.resolve(undefined),
    invites: () => Promise.resolve([]),
    send: () => {},
    list: () => Promise.resolve(members),
    teams: () => {
      throw Error('should not touch teams')
    },
  }
  await expect(
    govern(repo, alice, { op: 'remove', org: 'acme', target: alice }, (id) =>
      Promise.resolve(id === alice),
    ),
  ).rejects.toThrow('Last owner')
})
