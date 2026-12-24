import type { BudgetTarget, Wallet, WalletOwner } from '../domain/operations-wallet.aggregates'
import type { issue } from '../domain/operations-transaction.aggregates'

type AssetTransaction = ReturnType<typeof issue>['transaction']
export type WalletStore = {
  load: (id: string) => Promise<Wallet | null>
  loadTransaction: (id: string) => Promise<AssetTransaction | null>
  create: (wallet: Wallet) => void
  save: (wallet: Wallet) => void
  record: (transaction: AssetTransaction) => void
}
export type WalletAuthorization = (
  request:
    | { action: 'create' | 'read'; owner: WalletOwner }
    | { action: 'issue'; owner: WalletOwner; actorAccountId: string }
    | {
        action: 'transfer'
        owner: WalletOwner
        target: WalletOwner
        actorAccountId: string
        budgetId?: string
        budgetTarget?: BudgetTarget
      }
    | {
        action: 'allocate' | 'close'
        owner: WalletOwner
        actorAccountId: string
        budgetTarget: BudgetTarget
      },
) => Promise<boolean>
