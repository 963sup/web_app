import { nonNegativeRate } from './compensation-rate.value-objects'
import { decideApproval, requestApproval } from './compensation-approval.value-objects'
import type { Approval } from './compensation-approval.value-objects'

import { salaryBand } from './compensation-salary-band.aggregates'
import type { SalaryBand } from './compensation-salary-band.aggregates'

export type Compensation = Readonly<{
  id: string
  organizationId: string
  accountId: string
  membershipRevision: string
  basis: {
    assignmentId: string
    seat: string
    title: string
    revision: number
  }
  jobCode: string
  rate: number
  effectiveFrom: number
  band: SalaryBand
  approval: Approval
}>

export function proposeCompensation(
  input: Omit<Compensation, 'approval' | 'band'>,
  band: SalaryBand,
  actor: string,
  at: number,
): Compensation {
  const range = salaryBand(band)
  if (
    !input.basis.assignmentId.trim() ||
    !input.basis.seat.trim() ||
    !Number.isSafeInteger(input.basis.revision) ||
    input.basis.revision < 1 ||
    !input.id.trim() ||
    !input.accountId.trim() ||
    !input.membershipRevision.trim() ||
    input.organizationId !== range.organizationId ||
    range.jobCode !== input.jobCode ||
    nonNegativeRate(input.rate) < range.minimum ||
    input.rate > range.maximum ||
    !Number.isSafeInteger(input.effectiveFrom) ||
    input.effectiveFrom < at
  )
    throw Error('Invalid compensation')
  return { ...input, band: range, approval: requestApproval(actor, at) }
}

export function decideCompensation(
  value: Compensation,
  status: 'approved' | 'rejected',
  actor: string,
  at: number,
  reason: string,
): Compensation {
  if (status === 'approved' && at > value.effectiveFrom) throw Error('Effective date elapsed')
  return { ...value, approval: decideApproval(value.approval, status, actor, at, reason) }
}
