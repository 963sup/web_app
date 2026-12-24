import { contribution } from './operations-contribution.value-objects'

export type SalaryBand = Readonly<{
  organizationId: string
  jobGradeId: string
  versionId: string
  minimum: number
  midpoint: number
  maximum: number
}>
export function salaryBand(input: SalaryBand): SalaryBand {
  const { organizationId, jobGradeId, versionId, minimum, midpoint, maximum } = input
  if (
    !organizationId.trim() ||
    !jobGradeId.trim() ||
    !versionId.trim() ||
    contribution(minimum) > contribution(midpoint) ||
    contribution(midpoint) > contribution(maximum)
  )
    throw Error('Invalid salary band')
  return { ...input }
}
