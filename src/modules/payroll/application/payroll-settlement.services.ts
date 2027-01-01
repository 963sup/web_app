import type { TimesheetSource } from '../../timesheet/contracts'
import type { CompensationRatePort } from '../../compensation/contracts'
import type { FinanceTransferPort } from '../../finance/contracts'
import {
  decideSettlement,
  paySettlement,
  proposeSettlement,
} from '../domain/payroll-settlement.aggregates'
import type { SettlementAuthorization, SettlementStore } from '../ports/payroll-settlement.ports'

/**
 * Coordinates settlement proposals, independent approvals, and atomic payouts
 * across sheet, compensation, and finance public ports inside one transaction.
 */
export function settlementOperations(
  store: SettlementStore,
  finance: FinanceTransferPort,
  authorize: SettlementAuthorization,
  actorAccountId: string,
  timesheetSource?: TimesheetSource,
  compensationRates?: CompensationRatePort,
) {
  async function requireSettlement(timesheetId: string, action: 'decide' | 'pay') {
    const value = await store.load(timesheetId)
    if (
      !value ||
      value.timesheetId !== timesheetId ||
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
    async propose(timesheetId: string, at: number) {
      if (!timesheetSource || !compensationRates || !actorAccountId.trim()) throw Error('Denied')
      const sheet = await timesheetSource.approved(timesheetId)
      if (
        !sheet ||
        sheet.id !== timesheetId ||
        !(await authorize({
          actorAccountId,
          organizationId: sheet.organizationId,
          accountId: sheet.accountId,
          action: 'propose',
        }))
      )
        throw Error('Denied')
      if (await store.load(timesheetId)) throw Error('Settlement exists')
      const effective = await compensationRates.resolveForWindow({
        organizationId: sheet.organizationId,
        accountId: sheet.accountId,
        membershipRevision: sheet.membershipRevision,
        startAt: sheet.startAt,
        endAt: sheet.endAt,
      })
      if (!effective) throw Error('Missing or changing compensation')
      const value = proposeSettlement(timesheetId, sheet, effective, actorAccountId, at)
      store.create(value)
      return value
    },
    async decide(timesheetId: string, status: 'approved' | 'rejected', at: number, reason: string) {
      const value = await requireSettlement(timesheetId, 'decide')
      const next = decideSettlement(value, status, actorAccountId, at, reason)
      store.save(next)
      return next
    },
    async pay(timesheetId: string, at: number) {
      const value = await requireSettlement(timesheetId, 'pay')
      if (value.payment) return value
      if (value.approval.status === 'approved' && value.approval.decidedBy === actorAccountId)
        throw Error('Independent payment required')
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(timesheetId)) throw Error('Invalid sheet id')
      const transactionId = 'settlement-' + timesheetId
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
