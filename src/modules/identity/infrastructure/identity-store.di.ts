import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { sessions } from '../../../infrastructure/firebase/session.server'
import { accounts } from '../adapters/identity-account.outbound'

function identityStores(db: Database, tx: Transaction) {
  return { accounts: accounts(db, tx), store: sessions(db, tx) }
}

export function withIdentityStores<T>(
  run: (repository: ReturnType<typeof accounts>, store: ReturnType<typeof sessions>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) => {
    const { accounts: repository, store } = identityStores(db, tx)
    return run(repository, store)
  })
}
