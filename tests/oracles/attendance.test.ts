import { expect, test } from 'vitest'
import {
  assess,
  point,
} from '../../src/contexts/operations/domain/operations-work-location.aggregates'
import { step } from '../../src/contexts/operations/domain/operations-attendance.aggregates'

test('independent legal edges across midnight', () => {
  const allowed: Record<string, Record<string, string>> = {
    off: { enter: 'working' },
    working: { pause: 'resting', leave: 'off', move: 'moving' },
    resting: { resume: 'working', leave: 'off' },
    moving: { arrive: 'working', abort: 'off' },
  }
  for (const state of ['off', 'working', 'resting', 'moving'] as const)
    for (const action of ['enter', 'leave', 'pause', 'resume', 'move', 'arrive', 'abort', 'fake']) {
      const run = () => step(state, action, 86399999, 86400001)
      if (allowed[state][action]) expect(run()).toBe(allowed[state][action])
      else expect(run).toThrow()
    }
  expect(() => step('working', 'pause', 3, 2)).toThrow()
})
test('location boundaries and freshness', () => {
  const center = point(0, 0)
  const check = (lat = 0, lng = 0, accuracy = 50, captured = 0, radius = 100) =>
    assess(center, radius, { lat, lng, accuracy, captured }, 60000)
  expect(check().distance).toBe(0)
  expect(check(0, 0.00089).distance).toBeCloseTo(99, 0)
  for (const args of [
    [91],
    [-91],
    [NaN],
    [0, 181],
    [0, Infinity],
    [0, 0, -1],
    [0, 0, 51],
    [0, 0, 0, -1],
    [0, 0, 0, 60001],
    [0, 0, 0, 0, 0],
    [0, 0, 0, 0, -1],
    [0, 0.001],
  ])
    expect(() => check(...args)).toThrow()
})
