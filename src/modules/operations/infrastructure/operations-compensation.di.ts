import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { compensations } from '../adapters/operations-compensation.outbound'
import { salaryBands } from '../adapters/operations-salary-band.outbound'
import { compensationOperations } from '../application/operations-compensation.services'
import type { CompensationAuthorization } from '../ports/operations-compensation.ports'

export function withCompensationOperations<T>(
  actorAccountId: string,
  authorization: (db: Database, tx: Transaction) => CompensationAuthorization,
  run: (operations: ReturnType<typeof compensationOperations>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      compensationOperations(
        compensations(db, tx),
        salaryBands(db, tx),
        authorization(db, tx),
        actorAccountId,
      ),
    ),
  )
}
