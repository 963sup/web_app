import type { AccountId } from './identity-account-id.value-objects'
import type { Account } from './identity-account.aggregates'

export type AccountRepository = {
  owner: AccountId | null
  load: (id: AccountId) => Promise<Account | null>
  save: (account: Account) => void
}
