import type { Policy } from '../domain/compensation-policy.aggregates'

export type Rate = {
  id: string
  organizationId: string
  accountId: string
  membershipRevision: string
  assignmentId: string
  jobCode: string
  primaryRate?: number
  components?: Array<{ jobCode: string; base: number; bps: number; amount: number }>
  policyId: string
  rate: number
  effectiveFrom: number
  actor: string
  consent: string
  ended: boolean
}
export type CompensationStore = {
  policies: (org: string) => Promise<Array<Policy>>
  save: (value: Policy) => void
  rates: (org: string, account?: string) => Promise<Array<Rate>>
  append: (value: Rate) => void
}
