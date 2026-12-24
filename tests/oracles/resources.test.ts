import { expect, test } from 'vitest'
import { reserve } from '../../src/contexts/operations/domain/operations-budget.aggregates'
import { nextVersion } from '../../src/contexts/operations/domain/operations-document.aggregates'
import { capacity } from '../../src/contexts/operations/domain/operations-license.aggregates'

test('budget conserves minor units', () => {
  const b = { available: 31, currency: 'USD', closed: false, start: 10, end: 20 }
  expect(reserve(b, 31, 'USD', 10)).toBe(0)
  for (const n of [0, -1, 0.3, 32, NaN]) expect(() => reserve(b, n, 'USD', 11)).toThrow()
  expect(() => reserve(b, 1, 'TWD', 11)).toThrow()
  expect(() => reserve(b, 1, 'USD', 20)).toThrow()
  expect(() => reserve({ ...b, closed: true }, 1, 'USD', 11)).toThrow()
})
test('published versions advance only from the observed head', () => {
  expect(nextVersion(3, 3, false)).toBe(4)
  expect(() => nextVersion(3, 2, false)).toThrow()
  expect(() => nextVersion(3, 3, true)).toThrow()
})
test('active entitlements require a free integral seat', () => {
  const l = { seats: 2, start: 10, end: 20, terminated: false }
  expect(capacity(l, 1, 10)).toBe(1)
  for (const now of [9, 20]) expect(() => capacity(l, 1, now)).toThrow()
  for (const seats of [0, 1, 1.5]) expect(() => capacity({ ...l, seats }, 1, 10)).toThrow()
  expect(() => capacity({ ...l, terminated: true }, 1, 10)).toThrow()
})
