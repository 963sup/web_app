import { access } from '../domain/account.aggregate'
import type { Account } from '../domain/account.aggregate'

export function currentAccount(account: Account | null, actor: string) {
  if (!account || !access(account, actor)) return null
  return {
    userId: account.id,
    providers: account.bindings.map((b) => b.identity.provider),
    ...(account.handle ? { handle: account.handle } : {}),
  }
}
