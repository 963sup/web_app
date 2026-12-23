import type { Account } from './account.aggregate'

export type AccountRepository = {
  owner: string | null
  load: (id: string) => Promise<Account | null>
  save: (account: Account) => void
}
