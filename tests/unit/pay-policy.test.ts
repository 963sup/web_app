import { expect, test } from 'vitest'
import {
  hourlyRate,
  validateRules,
} from '../../src/modules/compensation/domain/compensation-policy.aggregates'
import {
  decideApproval,
  requestApproval,
} from '../../src/modules/compensation/domain/compensation-approval.value-objects'

test('rules reject invalid bases and overflow, round only once and preserve independent approval', () => {
  const rules = { bases: [{ family: 'QA', base: 10 }], positionBps: 2500, gradeBps: 500 }
  expect(hourlyRate(rules, 'QA12')).toBe(11)
  expect(hourlyRate(rules, 'QA22')).toBe(13)
  for (const base of [0, -1, 0.1, Number.MAX_SAFE_INTEGER])
    expect(() => validateRules({ ...rules, bases: [{ family: 'QA', base }] })).toThrow()
  expect(() => validateRules({ ...rules, bases: [...rules.bases, ...rules.bases] })).toThrow()
  expect(() => validateRules({ ...rules, gradeBps: -1 })).toThrow()
  expect(() => decideApproval(requestApproval('a', 10), 'approved', 'a', 11, 'ok')).toThrow()
})
