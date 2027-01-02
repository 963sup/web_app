import {
  calculateGrid,
  checkDuties,
  familyPattern,
  parseJob,
} from '../../../shared/kernel/job-code'
import type { Approval } from '../../../shared/kernel/approval'

type Rules = {
  bases: ReadonlyArray<{
    family: string
    allowSecondary?: boolean | undefined
    secondaryBps?: number | undefined
    positionBps: number
    gradeBps: number
    base: number
    overrides?: ReadonlyArray<{ code: string; formula: string }> | undefined
  }>
}
export type Policy = Rules & {
  id: string
  organizationId: string
  previous: string
  approval: Approval
  consent: string
}
export function validateRules(rules: Rules) {
  const { bases } = rules
  if (!bases.length || new Set(bases.map((b) => b.family)).size !== bases.length)
    throw Error('Invalid policy')
  for (const { family, base, allowSecondary, secondaryBps } of bases) {
    if (
      (allowSecondary !== undefined && typeof allowSecondary !== 'boolean') ||
      ((allowSecondary || secondaryBps !== undefined) &&
        (!Number.isSafeInteger(secondaryBps) ||
          secondaryBps === undefined ||
          secondaryBps < 0 ||
          secondaryBps > 10000 ||
          secondaryBps % 500 !== 0))
    )
      throw Error('Invalid secondary policy')
    if (!familyPattern.test(family) || !Number.isSafeInteger(base) || base <= 0)
      throw Error('Invalid base')
    ratesFor(rules, family)
  }
}
export function hourlyRate(rules: Rules, code: string) {
  return ratesFor(rules, parseJob(code).family)(code)
}
export function ratesFor(rules: Rules, family: string) {
  const row = rules.bases.find((b) => b.family === family)
  if (!row) throw Error('Missing family base')
  return calculateGrid(family, row.base, row.positionBps, row.gradeBps, row.overrides)
}

export function allowance(rate: number, bps: number) {
  return Number((BigInt(rate) * BigInt(bps) + 5000n) / 10000n)
}
export function assignmentRate(
  rules: Rules,
  primary: string,
  secondary: ReadonlyArray<string> = [],
  previous: ReadonlyArray<string> = [],
) {
  checkDuties(primary, secondary)
  const primaryRate = hourlyRate(rules, primary)
  const components = secondary.map((jobCode) => {
    const rule = rules.bases.find((b) => b.family === parseJob(jobCode).family)
    if (!rule || (!rule.allowSecondary && !previous.includes(jobCode)))
      throw Error('Secondary disabled')
    const base = hourlyRate(rules, jobCode)
    const bps = rule.allowSecondary ? rule.secondaryBps : 0
    if (bps === undefined) throw Error('Missing coefficient')
    return { jobCode, base, bps, amount: allowance(base, bps) }
  })
  const rate = components.reduce((sum, item) => sum + item.amount, primaryRate)
  if (!Number.isSafeInteger(rate)) throw Error('Rate overflow')
  return { rate, primaryRate, components }
}
