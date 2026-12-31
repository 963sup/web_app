import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { attendances } from '../adapters/attendance-record.outbound'
import { attendanceOperations } from '../application/attendance-record.services'
import type { AttendanceAuthorization } from '../ports/attendance-record.ports'

export function withAttendanceOperations<T>(
  accountId: string,
  authorization: (db: Database, tx: Transaction) => AttendanceAuthorization,
  run: (operations: ReturnType<typeof attendanceOperations>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(attendanceOperations(attendances(db, tx), accountId, authorization(db, tx))),
  )
}
