import type { AttendanceSettlementSource } from '../../attendance/ports/attendance-settlement-source.ports'
import type { CompensationRatePort } from '../../compensation/ports/compensation-rate.ports'
import type { FinanceTransferPort } from '../../finance/ports/finance-transfer.ports'
import {
  decideSettlement,
  paySettlement,
  proposeSettlement,
} from '../domain/payroll-settlement.aggregates'
import type { SettlementAuthorization, SettlementStore } from '../ports/payroll-settlement.ports'

/**
 * Coordinates settlement proposals, independent approvals, and atomic payouts
 * across attendance, compensation, and finance public ports inside one transaction.
 */
export function settlementOperations(
  store: SettlementStore,
  finance: FinanceTransferPort,
  authorize: SettlementAuthorization,
  actorAccountId: string,
  attendanceSource?: AttendanceSettlementSource,
  compensationRates?: CompensationRatePort,
) {
  async function requireSettlement(attendanceId: string, action: 'decide' | 'pay') {
    const value = await store.load(attendanceId)
    if (
      !value ||
      value.attendanceId !== attendanceId ||
      !actorAccountId.trim() ||
      !(await authorize({
        actorAccountId,
        organizationId: value.organizationId,
        accountId: value.accountId,
        action,
      }))
    )
      throw Error('Denied')
    return value
  }
  return {
    async propose(attendanceId: string, at: number) {
      if (!attendanceSource || !compensationRates || !actorAccountId.trim()) throw Error('Denied')
      const attendance = await attendanceSource.completed(attendanceId)
      if (
        !attendance ||
        attendance.id !== attendanceId ||
        !(await authorize({
          actorAccountId,
          organizationId: attendance.organizationId,
          accountId: attendance.accountId,
          action: 'propose',
        }))
      )
        throw Error('Denied')
      if (await store.load(attendanceId)) throw Error('Settlement exists')
      const effective = await compensationRates.resolveForWindow({
        organizationId: attendance.organizationId,
        accountId: attendance.accountId,
        membershipRevision: attendance.membershipRevision,
        startAt: attendance.clockInAt,
        endAt: attendance.clockOutAt,
      })
      if (!effective) throw Error('Missing or changing compensation')
      const value = proposeSettlement(attendanceId, attendance, effective, actorAccountId, at)
      store.create(value)
      return value
    },
    async decide(
      attendanceId: string,
      status: 'approved' | 'rejected',
      at: number,
      reason: string,
    ) {
      const value = await requireSettlement(attendanceId, 'decide')
      const next = decideSettlement(value, status, actorAccountId, at, reason)
      store.save(next)
      return next
    },
    async pay(attendanceId: string, at: number) {
      const value = await requireSettlement(attendanceId, 'pay')
      if (value.payment) return value
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(attendanceId)) throw Error('Invalid attendance id')
      const transactionId = 'settlement-' + attendanceId
      const next = paySettlement(value, transactionId, at)
      if (await finance.hasTransaction(transactionId))
        throw Error('Settlement transaction conflict')
      await finance.transfer({
        transactionId,
        sourceOrganizationId: value.organizationId,
        targetAccountId: value.accountId,
        amount: value.amount,
        actorAccountId,
      })
      store.save(next)
      return next
    },
  }
}
