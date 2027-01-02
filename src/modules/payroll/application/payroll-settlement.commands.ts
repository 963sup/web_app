import { requiredInput } from '../../../shared/primitives/values'
import type { TimesheetSource } from '../../timesheet/contracts'
import type { CompensationRatePort } from '../../compensation/contracts'
import type { FinanceTransferPort } from '../../finance/contracts'
import type { SettlementAuthorization, SettlementStore } from '../ports/payroll-settlement.ports'
import { settlementOperations } from './payroll-settlement.services'

import type { PayrollCommand } from './payroll-api.dtos'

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
      const timesheetId = requiredInput(row.timesheetId)
      const result = await settlement.propose(timesheetId, now)
      writeAudit('proposeSettlement', 'settlement', timesheetId, result.organizationId)
      return result
    }
    case 'decideSettlement': {
      const timesheetId = requiredInput(row.timesheetId)
      const result = await settlement.decide(
        timesheetId,
        row.status,
        now,
        requiredInput(row.reason),
      )
      writeAudit('decideSettlement', 'settlement', timesheetId, result.organizationId, {
        decision: row.status,
      })
      return result
    }
    case 'paySettlement': {
      const timesheetId = requiredInput(row.timesheetId)
      const result = await settlement.pay(timesheetId, now)
      writeAudit('paySettlement', 'settlement', timesheetId, result.organizationId)
      return result
    }
  }
}
