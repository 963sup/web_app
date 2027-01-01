import { scopedRecords } from '../../../infrastructure/firebase/scoped-records.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { reviewed, validatePeriod, validateReview } from '../../../shared/kernel/work-period'
import { shape, text } from '../../../shared/primitives/schema'

const read = shape({ ...reviewed, note: text }, true)
export function exceptions(db: Database, tx: Transaction, org: string) {
  return scopedRecords(
    db.collection('organizations').doc(org).collection('timeExceptions'),
    tx,
    org,
    read,
    (row) => {
      validatePeriod(row)
      validateReview(row)
      if (row.endAt > row.approval.requestedAt || row.note.length > 200)
        throw Error('Invalid exception')
    },
  )
}

// Serialize competing interval claims even when both range queries are initially empty.
export async function reserveCalendar(db: Database, tx: Transaction, org: string, user: string) {
  const ref = db.collection('organizations').doc(org).collection('calendarVersions').doc(user)
  const version = await tx.get(ref)
  return () => tx.set(ref, { revision: (version.get('revision') ?? 0) + 1 })
}
