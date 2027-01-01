import { scopedRecords } from '../../../infrastructure/firebase/scoped-records.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { period, validatePeriod } from '../../../shared/kernel/work-period'
import { flag, shape, text } from '../../../shared/primitives/schema'

const read = shape({ ...period, team: text, teamKey: text, createdBy: text, cancelled: flag }, true)
export function shifts(db: Database, tx: Transaction, org: string) {
  return scopedRecords(
    db.collection('organizations').doc(org).collection('plannedShifts'),
    tx,
    org,
    read,
    (row) => {
      validatePeriod(row)
      if (!row.team || !row.createdBy) throw Error('Invalid shift')
    },
  )
}
