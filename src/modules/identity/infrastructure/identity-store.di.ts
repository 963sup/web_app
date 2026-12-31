import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import { sessions } from '../../../infrastructure/firebase/session.server'
import { accounts } from '../adapters/identity-account.outbound'

export function withIdentityStores<T>(
  run: (repository: ReturnType<typeof accounts>, store: ReturnType<typeof sessions>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) => run(accounts(db, tx), sessions(db, tx)))
}
