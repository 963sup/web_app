import { restoreWallet } from '../domain/operations-wallet.aggregates'
import { positiveContribution } from '../domain/operations-contribution.value-objects'
import type { WalletOwner } from '../domain/operations-wallet.aggregates'
import type { WalletStore } from '../ports/operations-wallet.ports'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'

export function wallets(db: Database, tx: Transaction): WalletStore {
  const records = db.collection('operationsWallets')
  const transactions = db.collection('operationsTransactions')
  return {
    async load(id) {
      const row = (await tx.get(records.doc(id))).data()
      if (!row) return null
      if (
        row.id !== id ||
        typeof row.balance !== 'number' ||
        !row.owner ||
        typeof row.owner !== 'object'
      )
        throw Error('Invalid wallet snapshot')
      return restoreWallet(id, row.owner as WalletOwner, row.balance, row.budgets)
    },
    async loadTransaction(id) {
      const row = (await tx.get(transactions.doc(id))).data()
      if (!row) return null
      if (
        row.id !== id ||
        typeof row.to !== 'string' ||
        typeof row.amount !== 'number' ||
        typeof row.actorAccountId !== 'string' ||
        !row.actorAccountId.trim() ||
        (row.budgetId !== undefined &&
          (row.kind !== 'transfer' || typeof row.budgetId !== 'string' || !row.budgetId.trim())) ||
        (row.kind !== 'issuance' && row.kind !== 'transfer') ||
        (row.kind === 'transfer'
          ? typeof row.from !== 'string' || row.from === row.to
          : row.from !== undefined || row.to !== 'platform')
      )
        throw Error('Invalid transaction snapshot')
      return {
        id,
        kind: row.kind,
        to: row.to,
        amount: positiveContribution(row.amount),
        actorAccountId: row.actorAccountId,
        ...(row.kind === 'transfer'
          ? {
              from: row.from as string,
              ...(row.budgetId === undefined ? {} : { budgetId: row.budgetId as string }),
            }
          : {}),
      }
    },
    create(wallet) {
      tx.create(records.doc(wallet.id), wallet)
    },
    save(wallet) {
      tx.set(records.doc(wallet.id), wallet)
    },
    record(transaction) {
      tx.create(transactions.doc(transaction.id), transaction)
    },
  }
}
