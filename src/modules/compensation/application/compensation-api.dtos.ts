import type { CatalogEntry } from '../../../shared/kernel/job-code'
import type { Commands } from '../../../shared/primitives/schema'
import { endpoint, numeric, one, optional, shape, text } from '../../../shared/primitives/schema'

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
      jobCode: text,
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
  catalog?: ReadonlyArray<CatalogEntry>
  members: ReadonlyArray<
    Readonly<{
      id: string
      label: string
      job?: { jobCode: string; title: string }
    }>
  >
  bands?: ReadonlyArray<
    Readonly<{
      jobCode: string
      minimum: number
      midpoint: number
      maximum: number
    }>
  >
  salaryRequests: ReadonlyArray<
    Readonly<{
      id: string
      jobCode: string
      minimum: number
      midpoint: number
      maximum: number
    }>
  >
  compensationRequests: ReadonlyArray<
    Readonly<{
      id: string
      title?: string
      accountId: string
      label: string
      jobCode: string
      rate: number
      effectiveFrom: number
    }>
  >
}>
