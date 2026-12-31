import { nonNegativeRate } from './compensation-rate.value-objects'

export type SalaryBand = Readonly<{
  organizationId: string
  jobGradeId: string
  familyId?: string
  versionId: string
  minimum: number
  midpoint: number
  maximum: number
}>
export function salaryBand(input: SalaryBand): SalaryBand {
  const { organizationId, jobGradeId, versionId, minimum, midpoint, maximum } = input
  if (
    (input.familyId !== undefined &&
      (typeof input.familyId !== 'string' ||
        !input.familyId.trim() ||
        input.familyId !== input.familyId.trim() ||
        input.familyId.length > 100)) ||
    !organizationId.trim() ||
    !jobGradeId.trim() ||
    !versionId.trim() ||
    nonNegativeRate(minimum) > nonNegativeRate(midpoint) ||
    nonNegativeRate(midpoint) > nonNegativeRate(maximum)
  )
    throw Error('Invalid salary band')
  return { ...input }
}
