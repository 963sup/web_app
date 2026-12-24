import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { resources } from '../adapters/operations-resources.outbound'
import { scheduleStore } from '../adapters/operations-schedule.outbound'

export function operationsStore(db: Database, tx: Transaction) {
  return (org: string) => ({
    ...scheduleStore(db, tx, org),
    resources: resources(db, tx, org),
  })
}
