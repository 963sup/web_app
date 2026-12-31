import { availablePositions, parseJob } from '../../src/shared/kernel/job-code'
import { classification } from '../../src/modules/workforce/domain/workforce-job.aggregates'
import { expect, test } from 'vitest'
import { hourlyRate } from '../../src/modules/compensation/domain/compensation-policy.aggregates'

test('a promotion may reduce the rate and an override can preserve a higher grade', () => {
  const rules = { bases: [{ family: 'ENG', base: 40000 }], positionBps: 2500, gradeBps: 500 }
  expect(hourlyRate(rules, 'ENG39')).toBe(92341)
  expect(hourlyRate(rules, 'ENG41')).toBe(78125)
  expect(hourlyRate(rules, 'ENG42')).toBe(82031)
  expect(hourlyRate(rules, 'ENG32')).toBe(65625)
  expect(() => hourlyRate(rules, 'HR32')).toThrow()
})
test('the catalog and the server admit the same job codes', () => {
  const family = { code: 'ENG', active: true, revision: 1, name: '工程', maxGrade: 0 }
  const role = { ...family, code: 'ENG3', name: '資深', maxGrade: 2 }
  const catalog = [family, role]
  expect(parseJob('ENG32')).toEqual({ family: 'ENG', position: 'ENG3', grade: 2 })
  for (const code of ['ENG3', 'ENG30', 'ENG02', 'ENG123', 'ENG-32', 'eng32', '32', ' ENG32'])
    expect(() => parseJob(code)).toThrow()
  expect(availablePositions(catalog, 'ENG')).toEqual([role])
  expect(availablePositions(catalog, 'HR')).toEqual([])
  expect(classification(catalog, 'ENG32')).toEqual({ title: role.name, familyName: family.name })
  for (const code of ['ENG33', 'ENG41', 'HR32']) expect(classification(catalog, code)).toBeNull()
  for (const disabled of [role, family]) {
    const next = catalog.map((e) => (e === disabled ? { ...e, active: false } : e))
    expect(availablePositions(next, '')).toEqual([])
    expect(classification(next, 'ENG32')).toBeNull()
  }
})
