import { firebaseTransaction } from '../../../infrastructure/firebase/runtime.server'
import { compensations } from '../adapters/operations-compensation.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { settlements } from '../adapters/operations-settlement.outbound'
import { wallets } from '../adapters/operations-wallet.outbound'
import { settlementOperations } from '../application/operations-settlement.services'
import type { SettlementAuthorization } from '../ports/operations-settlement.ports'
import type { WalletAuthorization } from '../ports/operations-wallet.ports'

export function withSettlementOperations<T>(
  actorAccountId: string,
  authorization: (db: Database, tx: Transaction) => SettlementAuthorization,
  walletAuthorization: (db: Database, tx: Transaction) => WalletAuthorization,
  run: (operations: ReturnType<typeof settlementOperations>) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      settlementOperations(
        settlements(db, tx),
        wallets(db, tx),
        authorization(db, tx),
        walletAuthorization(db, tx),
        actorAccountId,
        compensations(db, tx),
      ),
    ),
  )
}
