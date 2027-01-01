import type { TimesheetSource } from '../../timesheet/contracts'
import type { CompensationRatePort } from '../../compensation/contracts'
import type { FinanceTransferPort } from '../../finance/contracts'
import type { SettlementAuthorization, SettlementStore } from '../ports/payroll-settlement.ports'
import { settlementOperations } from './payroll-settlement.services'

export type PayrollCommand =
  | { action: 'proposeSettlement'; organizationId: string; timesheetId: string }
  | {
      action: 'decideSettlement'
      organizationId: string
      timesheetId: string
      status: 'approved' | 'rejected'
      reason: string
    }
  | { action: 'paySettlement'; organizationId: string; timesheetId: string }

function str(value: string) {
  if (!value.trim() || value.length > 2000) throw Error('Invalid input')
  return value
}

export async function executePayroll(
  row: PayrollCommand,
  {
    actor,
    now,
    payments,
    finance,
    timesheetSource,
    compensationRates,
    permitted,
    writeAudit,
  }: {
    actor: string
    now: number
    payments: SettlementStore
    finance: FinanceTransferPort
    timesheetSource: TimesheetSource
    compensationRates: CompensationRatePort
    permitted: SettlementAuthorization
    writeAudit: (
      action: PayrollCommand['action'],
      kind: string,
      id: string,
      org?: string,
      summary?: { decision: string },
    ) => void
  },
) {
  const settlement = settlementOperations(
    payments,
    finance,
    (request) =>
      request.organizationId === row.organizationId ? permitted(request) : Promise.resolve(false),
    actor,
    timesheetSource,
    compensationRates,
  )
  switch (row.action) {
    case 'proposeSettlement': {
      const timesheetId = str(row.timesheetId)
      const result = await settlement.propose(timesheetId, now)
      writeAudit('proposeSettlement', 'settlement', timesheetId, result.organizationId)
      return result
    }
    case 'decideSettlement': {
      const timesheetId = str(row.timesheetId)
      const result = await settlement.decide(timesheetId, row.status, now, str(row.reason))
      writeAudit('decideSettlement', 'settlement', timesheetId, result.organizationId, {
        decision: row.status,
      })
      return result
    }
    case 'paySettlement': {
      const timesheetId = str(row.timesheetId)
      const result = await settlement.pay(timesheetId, now)
      writeAudit('paySettlement', 'settlement', timesheetId, result.organizationId)
      return result
    }
  }
}
