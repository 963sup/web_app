import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { attendances } from '../adapters/operations-attendance.outbound'
import { attendanceOperations } from '../application/operations-attendance.services'
import type { AttendanceAuthorization } from '../ports/operations-attendance.ports'

// Trusted composition only; caller supplies verified account and transactional eligibility.
export function withAttendanceOperations<T>(
  accountId: string,
  authorization: (db: Database, tx: Transaction) => AttendanceAuthorization,
  run: (operations: ReturnType<typeof attendanceOperations>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(attendanceOperations(attendances(db, tx), accountId, authorization(db, tx))),
  )
}
