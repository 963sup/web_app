import type { Settlement } from '../domain/operations-settlement.aggregates'

export type SettlementStore = {
  load: (attendanceId: string) => Promise<Settlement | null>
  create: (value: Settlement) => void
  save: (value: Settlement) => void
}

export type SettlementAuthorization = (request: {
  actorAccountId: string
  organizationId: string
  accountId: string
  action: 'propose' | 'decide' | 'pay'
}) => Promise<boolean>
