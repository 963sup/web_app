import { scopedRecords } from '../../../infrastructure/firebase/scoped-records.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { reviewed, validatePeriod, validateReview } from '../../../shared/kernel/work-period'
import { flag, list, shape, text } from '../../../shared/primitives/schema'

const read = shape({ ...reviewed, scopes: list(text), paid: flag, category: text }, true)
export function absences(db: Database, tx: Transaction, org: string) {
  return scopedRecords(
    db.collection('organizations').doc(org).collection('leaveRequests'),
    tx,
    org,
    read,
    (row) => {
      validatePeriod(row)
      validateReview(row)
      if (!row.category.trim() || row.category.length > 80) throw Error('Invalid leave')
    },
  )
}
