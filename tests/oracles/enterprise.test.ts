import { expect, test } from 'vitest'
import {
  addEnterpriseOwner,
  approve,
  isEnterpriseOwner,
  removeEnterpriseOwner,
  slug,
  validSeat,
} from '../../src/modules/enterprise/domain/enterprise-enterprise.aggregates'
import {
  canManageEnterprise,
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
