import { endpoint, numeric, one, optional, shape, text } from '../../../shared/primitives/schema'

const org = { organizationId: text }
const decision = {
  organizationId: optional(text),
  status: one('approved', 'rejected'),
  reason: text,
}
const change = shape({ id: text })

export const compensationEndpoints = {
  createGrade: endpoint(
    { ...org, code: text, name: text, rank: numeric, description: optional(text) },
    change,
  ),
  proposeSalaryBand: endpoint(
    { ...org, jobGradeId: text, minimum: numeric, midpoint: numeric, maximum: numeric },
    change,
  ),
  decideSalaryBand: endpoint({ ...decision, id: text }, change),
  proposeCompensation: endpoint(
    {
      ...org,
      accountId: text,
      jobGradeId: text,
      rate: numeric,
      effectiveFrom: numeric,
      code: optional(text),
    },
    change,
  ),
  decideCompensation: endpoint({ ...decision, id: text }, change),
}

export type CompensationViewProjection = Readonly<{
  members: ReadonlyArray<Readonly<{ id: string; label: string }>>
  grades: ReadonlyArray<Readonly<{ id: string; code: string; name: string }>>
  bands?: ReadonlyArray<
    Readonly<{ jobGradeId: string; minimum: number; midpoint: number; maximum: number }>
  >
  salaryRequests: ReadonlyArray<
    Readonly<{
      id: string
      jobGradeId: string
      minimum: number
      midpoint: number
      maximum: number
    }>
  >
  compensationRequests: ReadonlyArray<
    Readonly<{
      id: string
      accountId: string
      label: string
      jobGradeId: string
      rate: number
      effectiveFrom: number
    }>
  >
}>
