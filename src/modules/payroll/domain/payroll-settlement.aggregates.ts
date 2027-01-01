import { nonNegativeAmount } from './payroll-amount.value-objects'
import { decideApproval, requestApproval } from '../../../shared/kernel/approval'
import type { Approval } from '../../../shared/kernel/approval'

import type { WorkPeriod } from '../../../shared/kernel/work-period'
/**
 * Approved compensation snapshot facts covering the sheet window.
 */
export type SettlementCompensation = Readonly<{
  id: string
  organizationId: string
  accountId: string
  membershipRevision: string
  rate: number
  effectiveFrom: number
}>

export type Settlement = Readonly<{
  id: string
  organizationId: string
  accountId: string
  timesheetId: string
  compensationId: string
  startAt: number
  endAt: number
  membershipRevision: string
  durationMs: number
  rate: number
  amount: number
  approval: Approval
  payment?: Readonly<{ transactionId: string; paidAt: number }>
}>

export function proposeSettlement(
  id: string,
  sheet: WorkPeriod,
  compensation: SettlementCompensation,
  actor: string,
  at: number,
): Settlement {
  const end = sheet.endAt
  if (
    !id.trim() ||
    end > at ||
    end <= sheet.startAt ||
    sheet.organizationId !== compensation.organizationId ||
    sheet.accountId !== compensation.accountId ||
    sheet.membershipRevision !== compensation.membershipRevision ||
    compensation.effectiveFrom > sheet.startAt
  )
    throw Error('Invalid settlement')
  const durationMs = nonNegativeAmount(end - sheet.startAt)
  const rate = nonNegativeAmount(compensation.rate)
  const amount = nonNegativeAmount(Number((BigInt(durationMs) * BigInt(rate)) / 3600000n))
  return {
    id,
    organizationId: sheet.organizationId,
    accountId: sheet.accountId,
    timesheetId: sheet.id,
    compensationId: compensation.id,
    startAt: sheet.startAt,
    endAt: sheet.endAt,
    membershipRevision: sheet.membershipRevision,
    durationMs,
    rate,
    amount,
    approval: requestApproval(actor, at),
  }
}

export function decideSettlement(
  value: Settlement,
  status: 'approved' | 'rejected',
  actor: string,
  at: number,
  reason: string,
): Settlement {
  return { ...value, approval: decideApproval(value.approval, status, actor, at, reason) }
}

export function paySettlement(value: Settlement, transactionId: string, at: number): Settlement {
  if (
    value.approval.status !== 'approved' ||
    value.payment ||
    !transactionId.trim() ||
    !Number.isSafeInteger(at) ||
    at < value.approval.decidedAt ||
    value.amount <= 0
  )
    throw Error('Invalid settlement payment')
  return { ...value, payment: { transactionId, paidAt: at } }
}
