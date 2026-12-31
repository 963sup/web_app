import { salaryBand } from './compensation-salary-band.aggregates'
import type { SalaryBand } from './compensation-salary-band.aggregates'
import { decideApproval, requestApproval } from './compensation-approval.value-objects'
import type { Approval } from './compensation-approval.value-objects'

export type SalaryBandVersion = Readonly<{
  id: string
  activateFrom?: string
  baseVersionId: string | null
  band: SalaryBand
  approval: Approval
}>
export function proposeSalaryBand(
  id: string,
  band: Omit<SalaryBand, 'versionId'>,
  baseVersionId: string | null,
  actor: string,
  at: number,
): SalaryBandVersion {
  if (!id.trim()) throw Error('Invalid band version')
  return {
    id,
    baseVersionId,
    band: salaryBand({ ...band, versionId: id }),
    approval: requestApproval(actor, at),
  }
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
