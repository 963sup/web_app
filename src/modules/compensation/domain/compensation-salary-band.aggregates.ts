import { parseJob } from '../../../shared/kernel/job-code'
import { nonNegativeRate } from './compensation-rate.value-objects'

export type SalaryBand = Readonly<{
  organizationId: string
  jobCode: string
  versionId: string
  minimum: number
  midpoint: number
  maximum: number
}>
export function salaryBand(input: SalaryBand): SalaryBand {
  const { organizationId, jobCode, versionId, minimum, midpoint, maximum } = input
  parseJob(jobCode)
  if (
    !organizationId.trim() ||
    !versionId.trim() ||
    nonNegativeRate(minimum) > nonNegativeRate(midpoint) ||
    nonNegativeRate(midpoint) > nonNegativeRate(maximum)
  )
    throw Error('Invalid salary band')
  return { ...input }
}
