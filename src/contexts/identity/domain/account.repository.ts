import type { AccountId } from './account-id.vo'
import type { Account } from './account.aggregate'

export type AccountRepository = {
  owner: AccountId | null
  load: (id: AccountId) => Promise<Account | null>
  save: (account: Account) => void
}
