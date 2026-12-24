import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { wallets } from '../adapters/operations-wallet.outbound'
import { walletOperations } from '../application/operations-wallet.services'
import type { WalletAuthorization } from '../ports/operations-wallet.ports'

// Trusted server composition only. Authorization must be bound to the authenticated
// actor and read mutable authority through the same transaction. No default grant.
export function withWalletOperations<T>(
  authorization: (db: Database, tx: Transaction) => WalletAuthorization,
  run: (operations: ReturnType<typeof walletOperations>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(walletOperations(wallets(db, tx), authorization(db, tx))),
  )
}
