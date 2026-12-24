import { salaryBand } from './operations-salary-band.aggregates'
import type { SalaryBand } from './operations-salary-band.aggregates'
import { requestApproval, decideApproval } from './operations-approval.value-objects'
import type { Approval } from './operations-approval.value-objects'

export type SalaryBandVersion = Readonly<{ id: string; band: SalaryBand; approval: Approval }>
export function proposeSalaryBand(
  id: string,
  band: SalaryBand,
  actor: string,
  at: number,
): SalaryBandVersion {
  if (!id.trim()) throw Error('Invalid band version')
  return { id, band: salaryBand(band), approval: requestApproval(actor, at) }
}
export function decideSalaryBand(
  value: SalaryBandVersion,
  status: 'approved' | 'rejected',
  actor: string,
  at: number,
  reason: string,
): SalaryBandVersion {
  return { ...value, approval: decideApproval(value.approval, status, actor, at, reason) }
}
