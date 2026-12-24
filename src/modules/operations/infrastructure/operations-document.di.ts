import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { documents } from '../adapters/operations-document.outbound'
import { documentOperations } from '../application/operations-document.services'
import type { DocumentAuthorization } from '../ports/operations-document.ports'

// Trusted composition only. One operation per transaction; no default authorization.
export function withDocumentOperations<T>(
  actor: string,
  authorization: (db: Database, tx: Transaction) => DocumentAuthorization,
  run: (operations: ReturnType<typeof documentOperations>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(documentOperations(documents(db, tx), actor, authorization(db, tx))),
  )
}
