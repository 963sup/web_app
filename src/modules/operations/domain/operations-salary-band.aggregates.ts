import { contribution } from './operations-contribution.value-objects'

export type SalaryBand = Readonly<{
  organizationId: string
  level: string
  minimum: number
  midpoint: number
  maximum: number
}>
export function salaryBand(input: SalaryBand): SalaryBand {
  const { organizationId, level, minimum, midpoint, maximum } = input
  if (
    !organizationId.trim() ||
    !level.trim() ||
    contribution(minimum) > contribution(midpoint) ||
    contribution(midpoint) > contribution(maximum)
  )
    throw Error('Invalid salary band')
  return { ...input }
}
