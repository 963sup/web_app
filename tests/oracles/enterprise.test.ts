import { manageEnterpriseTeam } from '../../src/modules/team/domain/team-enterprise.services'
import { expect, test } from 'vitest'
import {
  DEFAULT_ENTERPRISE_POLICY,
  addEnterpriseOwner,
  approve,
  capBasePermission,
  isEnterpriseOwner,
  normalizeEnterprisePolicy,
  removeEnterpriseOwner,
  slug,
  validSeat,
} from '../../src/modules/enterprise/domain/enterprise-enterprise.aggregates'
import { enterprise } from '../../src/modules/enterprise/application/enterprise-enterprise.commands'
import type { GroupStore } from '../../src/modules/enterprise/domain/enterprise-enterprise.repositories'
import {
  canManageEnterprise,
  requesterOwns,
  requireManagedEnterprise,
} from '../../src/modules/enterprise/application/enterprise-scope.queries'
import { internalRead } from '../../src/modules/collaboration/domain/collaboration-repository.aggregates'

test('approval requires exact pending revision, enterprise authority and a still-authorized requester', () => {
  const pending = { org: 'a', enterprise: 'group', id: 'one', requester: 'alice', active: false }
  expect(approve(pending, 'one', true, true)).toEqual({ ...pending, active: true })
  expect(() => approve(pending, 'old', true, true)).toThrow()
  expect(() => approve(pending, 'one', false, true)).toThrow()
  expect(() => approve(pending, 'one', true, false)).toThrow()
  expect(() => approve({ ...pending, active: true }, 'one', true, true)).toThrow()
})
test('a team seat belongs to one uninterrupted membership and affiliation', () => {
  const seat = { link: 'one', membership: 'm' }
  expect(validSeat(seat, 'one', 'm')).toBe(true)
  expect(validSeat(seat, 'two', 'm')).toBe(false)
  expect(validSeat(seat, 'one', 'new')).toBe(false)
  expect(validSeat(seat, 'one', null)).toBe(false)
})
test('internal is scoped to a live affiliation, never a missing or recycled scope', () => {
  expect(internalRead('one', 'one', true)).toBe(true)
  expect(internalRead('one', 'one', false)).toBe(false)
  expect(internalRead('one', 'two', true)).toBe(false)
  expect(internalRead(undefined, undefined, true)).toBe(false)
  expect(internalRead('one', 'one', true, false)).toBe(false)
})

test('external resource management checks remain with Enterprise', async () => {
  const repo = {
    get: (key: string) =>
      Promise.resolve(
        key === 'group' ? { slug: slug(key), name: 'Group', owners: ['alice'] } : undefined,
      ),
    team: (_key: string, team: string) => Promise.resolve(team === 'team'),
  }
  expect(await canManageEnterprise(repo, 'alice', 'group')).toBe(true)
  expect(await canManageEnterprise(repo, 'bob', 'group')).toBe(false)
  expect(await requireManagedEnterprise(repo, 'alice', 'GROUP', 'TEAM')).toEqual({
    key: 'group',
    team: 'team',
  })
  await expect(requireManagedEnterprise(repo, 'bob', 'group')).rejects.toThrow('ADMIN_REQUIRED')
  await expect(requireManagedEnterprise(repo, 'alice', 'missing')).rejects.toThrow('Not found')
  await expect(requireManagedEnterprise(repo, 'alice', 'group', 'missing')).rejects.toThrow(
    'Not found',
  )
})

test('multi-owner enterprise rejects duplicates and prevents removing the last owner', () => {
  expect(isEnterpriseOwner({ owners: ['alice', 'bob'] }, 'bob')).toBe(true)
  expect(isEnterpriseOwner({ owners: ['alice', 'bob'] }, 'carol')).toBe(false)
  expect(addEnterpriseOwner(['alice'], 'bob')).toEqual(['alice', 'bob'])
  expect(() => addEnterpriseOwner(['alice'], 'alice')).toThrow('Already owner')
  expect(removeEnterpriseOwner(['alice', 'bob'], 'alice')).toEqual(['bob'])
  expect(() => removeEnterpriseOwner(['alice'], 'alice')).toThrow('Last owner')
  expect(() => removeEnterpriseOwner(['alice', 'bob'], 'carol')).toThrow('Last owner')
})

test('an owner who rejoins must submit a new affiliation request', async () => {
  const access = {
    scope: (org: string) => org,
    organizations: () => Promise.resolve(['org']),
    role: () => Promise.resolve('owner' as const),
    membership: () => Promise.resolve('new'),
    team: () => Promise.resolve(null),
    teams: () => Promise.resolve([]),
  }
  const eligible = () => Promise.resolve(true)
  const pending = { org: 'org', requester: 'alice' }
  await expect(requesterOwns(access, eligible, pending)).resolves.toBe(false)
  await expect(requesterOwns(access, eligible, { ...pending, membership: 'old' })).resolves.toBe(
    false,
  )
  await expect(requesterOwns(access, eligible, { ...pending, membership: 'new' })).resolves.toBe(
    true,
  )
})

test('enterprise policy normalization and base permission ceiling enforce strict defaults', () => {
  expect(normalizeEnterprisePolicy(undefined)).toEqual(DEFAULT_ENTERPRISE_POLICY)
  expect(
    normalizeEnterprisePolicy({
      allowInternalRepositories: false,
      allowOutsideCollaborators: false,
      maxBasePermission: 'invalid',
    }),
  ).toEqual({
    allowInternalRepositories: false,
    allowOutsideCollaborators: false,
    maxBasePermission: 'write',
  })
  expect(capBasePermission('write', 'read')).toBe('read')
  expect(capBasePermission('read', 'none')).toBe('none')
  expect(capBasePermission('none', 'write')).toBe('none')
  expect(capBasePermission('read', 'write')).toBe('read')
})

test('removing an enterprise owner is blocked when all remaining owners are suspended', async () => {
  const alice = '11111111-1111-4111-8111-111111111111'
  const bob = '22222222-2222-4222-8222-222222222222'
  let updatedOwners: ReadonlyArray<string> | null = null
  const repo: GroupStore = {
    manageEnterpriseTeam,
    get: () =>
      Promise.resolve({
        slug: slug('acme'),
        name: 'Acme',
        owners: [alice, bob],
        policy: DEFAULT_ENTERPRISE_POLICY,
      }),
    owned: () => Promise.resolve([]),
    create: () => {},
    updateOwners: (_slug, owners) => {
      updatedOwners = owners
    },
    updatePolicy: () => {},
    link: () => Promise.resolve(undefined),
    links: () => Promise.resolve([]),
    save: () => {},
    detach: () => {},
    team: () => Promise.resolve(false),
    teams: () => Promise.resolve([]),
    createTeam: () => {},
    seats: () => Promise.resolve([]),
    assign: () => {},
    drop: () => {},
  }
  const access = {
    scope: (id: string) => id,
    organizations: () => Promise.resolve([]),
    role: () => Promise.resolve(null),
    membership: () => Promise.resolve(null),
    team: () => Promise.resolve(null),
    teams: () => Promise.resolve([]),
  }
  await expect(
    enterprise(
      repo,
      access,
      alice,
      { enterprise: 'acme', action: 'removeOwner', target: alice },
      (id) => Promise.resolve(id === alice),
    ),
  ).rejects.toThrow('Last owner')
  expect(updatedOwners).toBeNull()
})
