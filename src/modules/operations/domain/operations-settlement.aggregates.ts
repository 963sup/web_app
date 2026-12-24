import type { Attendance } from './operations-attendance.aggregates'
import type { Compensation } from './operations-compensation.aggregates'
import { contribution } from './operations-contribution.value-objects'
import { decideApproval, requestApproval } from './operations-approval.value-objects'
import type { Approval } from './operations-approval.value-objects'

export type Settlement = Readonly<{
  id: string
  organizationId: string
  accountId: string
  attendanceId: string
  compensationId: string
  durationMs: number
  rate: number
  amount: number
  approval: Approval
  payment?: Readonly<{ transactionId: string; paidAt: number }>
}>

export function proposeSettlement(
  id: string,
  attendance: Attendance,
  compensation: Compensation,
  actor: string,
  at: number,
): Settlement {
  const end = attendance.clockOutAt
  if (
    !id.trim() ||
    end === undefined ||
    end > at ||
    end < attendance.clockInAt ||
    attendance.organizationId !== compensation.organizationId ||
    attendance.accountId !== compensation.accountId ||
    attendance.membershipRevision !== compensation.membershipRevision ||
    compensation.approval.status !== 'approved' ||
    compensation.effectiveFrom > attendance.clockInAt
  )
    throw Error('Invalid settlement')
  const durationMs = contribution(end - attendance.clockInAt)
  const rate = contribution(compensation.rate)
  const amount = contribution(Number((BigInt(durationMs) * BigInt(rate)) / 3600000n))
  return {
    id,
    organizationId: attendance.organizationId,
    accountId: attendance.accountId,
    attendanceId: attendance.id,
    compensationId: compensation.id,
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
