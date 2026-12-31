import { familyPattern, parseJob } from '../../../shared/kernel/job-code'
import type { Approval } from './compensation-approval.value-objects'

type Rules = {
  bases: ReadonlyArray<{ family: string; base: number }>
  positionBps: number
  gradeBps: number
}
export type Policy = Rules & {
  id: string
  organizationId: string
  previous: string
  approval: Approval
  consent: string
}
export function validateRules(rules: Rules) {
  const { bases, positionBps, gradeBps } = rules
  if (
    !bases.length ||
    new Set(bases.map((b) => b.family)).size !== bases.length ||
    ![positionBps, gradeBps].every((n) => Number.isSafeInteger(n) && n >= 0)
  )
    throw Error('Invalid policy')
  for (const { family, base } of bases) {
    if (!familyPattern.test(family) || !Number.isSafeInteger(base) || base <= 0)
      throw Error('Invalid base')
    hourlyRate(rules, family + '99')
  }
}
export function hourlyRate(rules: Rules, code: string) {
  const { family, position, grade } = parseJob(code)
  const row = rules.bases.find((b) => b.family === family)
  if (!row) throw Error('Missing family base')
  const p = BigInt(position.slice(-1)) - 1n,
    g = BigInt(grade - 1),
    unit = 10000n
  const numerator =
    BigInt(row.base) *
    (unit + BigInt(rules.positionBps)) ** p *
    (unit + BigInt(rules.gradeBps)) ** g
  const denominator = unit ** (p + g)
  const value = Number((numerator + denominator / 2n) / denominator)
  if (!Number.isSafeInteger(value) || value <= 0) throw Error('Invalid rate')
  return value
}
