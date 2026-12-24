import { expect, test } from 'vitest'
import {
  approve,
  validSeat,
} from '../../src/contexts/enterprise/domain/enterprise-enterprise.aggregates'
import { internalRead } from '../../src/contexts/collaboration/domain/collaboration-repository.aggregates'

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
