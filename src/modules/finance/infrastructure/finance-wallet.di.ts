import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { wallets } from '../adapters/finance-wallet.outbound'
import { walletOperations } from '../application/finance-wallet.services'
import type { WalletAuthorization } from '../ports/finance-wallet.ports'

export function withWalletOperations<T>(
  authorization: (db: Database, tx: Transaction) => WalletAuthorization,
  run: (operations: ReturnType<typeof walletOperations>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(walletOperations(wallets(db, tx), authorization(db, tx))),
  )
}
