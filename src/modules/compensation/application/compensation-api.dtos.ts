import type { Commands } from '../../../shared/primitives/schema'
import {
  endpoint,
  flag,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

const org = { organizationId: text }
const decision = {
  organizationId: optional(text),
  status: one('approved', 'rejected'),
  reason: text,
}
const change = shape({ id: text })

export const compensationEndpoints = {
  proposeSalaryBand: endpoint(
    {
      ...org,
      jobGradeId: text,
      familyId: optional(text),
      activate: optional(flag),
      minimum: numeric,
      midpoint: numeric,
      maximum: numeric,
    },
    change,
  ),
  decideSalaryBand: endpoint({ ...decision, id: text }, change),
  proposeCompensation: endpoint(
    {
      ...org,
      accountId: text,
      rate: numeric,
      effectiveFrom: numeric,
    },
    change,
  ),
  decideCompensation: endpoint({ ...decision, id: text }, change),
}

export type PayCommand = Commands<typeof compensationEndpoints, never>
export type CompensationViewProjection = Readonly<{
  familyMode?: boolean
  families?: ReadonlyArray<{ id: string; code: string; name: string }>
  members: ReadonlyArray<
    Readonly<{
      id: string
      label: string
      job?: { jobGradeId: string; familyId: string; title: string }
    }>
  >
  grades: ReadonlyArray<Readonly<{ id: string; code: string; name: string }>>
  bands?: ReadonlyArray<
    Readonly<{
      familyId?: string
      jobGradeId: string
      minimum: number
      midpoint: number
      maximum: number
    }>
  >
  salaryRequests: ReadonlyArray<
    Readonly<{
      id: string
      jobGradeId: string
      familyId?: string
      activate?: boolean
      minimum: number
      midpoint: number
      maximum: number
    }>
  >
  compensationRequests: ReadonlyArray<
    Readonly<{
      id: string
      familyId?: string
      title?: string
      accountId: string
      label: string
      jobGradeId: string
      rate: number
      effectiveFrom: number
    }>
  >
}>
