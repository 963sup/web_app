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
  const rules = { bases: [{ family: 'QA', positionBps: 2500, gradeBps: 500, base: 10 }] }
  expect(hourlyRate(rules, 'QA12')).toBe(11)
  expect(hourlyRate(rules, 'QA22')).toBe(13)
  for (const base of [0, -1, 0.1, Number.MAX_SAFE_INTEGER])
    expect(() =>
      validateRules({
        ...rules,
        bases: [{ family: 'QA', positionBps: 2500, gradeBps: 500, base }],
      }),
    ).toThrow()
  expect(() => validateRules({ ...rules, bases: [...rules.bases, ...rules.bases] })).toThrow()
  expect(() =>
    validateRules({ bases: [{ family: 'QA', base: 10, positionBps: 0, gradeBps: -1 }] }),
  ).toThrow()
  expect(() => decideApproval(requestApproval('a', 10), 'approved', 'a', 11, 'ok')).toThrow()
})

test('cell arithmetic reads rounded local cells and rejects invalid dependencies', () => {
  const rules = (formula: string) => ({
    bases: [
      {
        family: 'ENG',
        positionBps: 2500,
        gradeBps: 500,
        base: 40000,
        overrides: [
          { code: 'ENG31', formula: '65000' },
          { code: 'ENG32', formula },
        ],
      },
    ],
  })
  expect(hourlyRate(rules('=ENG31 * 1.08'), 'ENG32')).toBe(70200)
  expect(hourlyRate(rules('=(BASE + 1) / 2'), 'ENG32')).toBe(20001)
  expect(hourlyRate(rules('50000'), 'ENG33')).toBe(68906)
  for (const formula of [
    '=HR11',
    '=ENG32',
    '=0',
    '=1/0',
    '=BASE*9999999999999',
    '=alert(1)',
    '=1+',
    '=-1',
    '1 2',
    '()',
    '1'.repeat(121),
  ])
    expect(() => validateRules(rules(formula))).toThrow()
  expect(hourlyRate(rules('=BASE × (1 + 25%)^2 × (1 + 5%)^1'), 'ENG32')).toBe(65625)
  expect(() => validateRules(rules('=2^99'))).toThrow()
  expect(() =>
    validateRules({
      bases: [
        {
          family: 'ENG',
          positionBps: 2500,
          gradeBps: 500,
          base: Number.MAX_SAFE_INTEGER,
          overrides: [{ code: 'ENG99', formula: '1' }],
        },
      ],
    }),
  ).toThrow()
  const loop = rules('=ENG31')
  loop.bases[0].overrides[0].formula = '=ENG32'
  expect(() => validateRules(loop)).toThrow('循環')
})

test('team grids have independent increments and cannot reference another team', () => {
  const eng = { family: 'ENG', base: 100, positionBps: 1000, gradeBps: 0 }
  const hse = { family: 'HSE', base: 100, positionBps: 0, gradeBps: 2000 }
  const rules = { bases: [eng, hse] }
  validateRules(rules)
  expect(hourlyRate(rules, 'ENG22')).toBe(110)
  expect(hourlyRate(rules, 'HSE22')).toBe(120)
  expect(() =>
    validateRules({ bases: [eng, { ...hse, overrides: [{ code: 'HSE11', formula: '=ENG11' }] }] }),
  ).toThrow()
})
