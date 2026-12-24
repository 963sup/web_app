import {
  closeBooking,
  displayStatus,
} from '../../src/contexts/operations/domain/operations-booking.aggregates'
import { expect, test } from 'vitest'
import {
  contains,
  overlaps,
  period,
} from '../../src/contexts/operations/domain/operations-effective-period.value-objects'
import { transition } from '../../src/contexts/operations/domain/operations-asset.aggregates'

test('half-open periods, containment and overlap in either order', () => {
  const a = period(10, 20)
  for (const [start, end, result] of [
    [1, 10, false],
    [1, 11, true],
    [10, 20, true],
    [19, 30, true],
    [20, 30, false],
  ] as const) {
    const b = period(start, end)
    expect(overlaps(a, b)).toBe(result)
    expect(overlaps(b, a)).toBe(result)
  }
  expect(contains(a, a)).toBe(true)
  expect(contains(a, period(10, 21))).toBe(false)
  expect(contains(a, period(9, 20))).toBe(false)
  for (const n of [10, 9, NaN, Infinity]) expect(() => period(10, n)).toThrow()
})
test('maintenance and retirement require a clear calendar and retirement is terminal', () => {
  expect(transition('active', 'maintain', false)).toBe('maintenance')
  expect(transition('maintenance', 'restore', false)).toBe('active')
  expect(() => transition('active', 'restore', false)).toThrow()
  for (const action of ['maintain', 'retire'])
    expect(() => transition('active', action, true)).toThrow()
  expect(() => transition('retired', 'restore', false)).toThrow()
})

test('the start belongs to usage and the end belongs to history', () => {
  const slot = { kind: 'asset' as const, start: 10, end: 20, status: 'scheduled' as const }
  expect(closeBooking(slot, 'cancel', 9)).toBe('cancelled')
  expect(() => closeBooking(slot, 'cancel', 10)).toThrow()
  expect(closeBooking(slot, 'release', 10)).toBe('released')
  expect(() => closeBooking(slot, 'complete', 10)).toThrow()
  expect(() => closeBooking(slot, 'release', 20)).toThrow()
  expect(displayStatus(slot, 19)).toBe('scheduled')
  expect(displayStatus(slot, 20)).toBe('expired')
  expect(displayStatus({ ...slot, status: 'cancelled' }, 21)).toBe('cancelled')
})
