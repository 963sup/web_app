import { calculateGrid, familyPattern, parseJob } from '../../../shared/kernel/job-code'
import type { Approval } from './compensation-approval.value-objects'

type Rules = {
  bases: ReadonlyArray<{
    family: string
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
  for (const { family, base } of bases) {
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
