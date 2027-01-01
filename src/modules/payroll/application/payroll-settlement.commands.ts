import type { AttendanceSettlementSource } from '../../attendance/ports/attendance-settlement-source.ports'
import type { CompensationRatePort } from '../../compensation/ports/compensation-rate.ports'
import type { FinanceTransferPort } from '../../finance/ports/finance-transfer.ports'
import type { SettlementAuthorization, SettlementStore } from '../ports/payroll-settlement.ports'
import { settlementOperations } from './payroll-settlement.services'

export type PayrollCommand =
  | { action: 'proposeSettlement'; organizationId: string; attendanceId: string }
  | {
      action: 'decideSettlement'
      organizationId: string
      attendanceId: string
      status: 'approved' | 'rejected'
      reason: string
    }
  | { action: 'paySettlement'; organizationId: string; attendanceId: string }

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
    attendanceSource,
    compensationRates,
    permitted,
    writeAudit,
  }: {
    actor: string
    now: number
    payments: SettlementStore
    finance: FinanceTransferPort
    attendanceSource: AttendanceSettlementSource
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
    attendanceSource,
    compensationRates,
  )
  switch (row.action) {
    case 'proposeSettlement': {
      const attendanceId = str(row.attendanceId)
      const result = await settlement.propose(attendanceId, now)
      writeAudit('proposeSettlement', 'settlement', attendanceId, result.organizationId)
      return result
    }
    case 'decideSettlement': {
      const attendanceId = str(row.attendanceId)
      const result = await settlement.decide(attendanceId, row.status, now, str(row.reason))
      writeAudit('decideSettlement', 'settlement', attendanceId, result.organizationId, {
        decision: row.status,
      })
      return result
    }
    case 'paySettlement': {
      const attendanceId = str(row.attendanceId)
      const result = await settlement.pay(attendanceId, now)
      writeAudit('paySettlement', 'settlement', attendanceId, result.organizationId)
      return result
    }
  }
}
