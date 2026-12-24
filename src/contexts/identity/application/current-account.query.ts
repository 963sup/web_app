import { access } from '../domain/identity-account.aggregates'
import type { Account } from '../domain/identity-account.aggregates'

export function currentAccount(account: Account | null, actor: string) {
  if (!account || !access(account, actor)) return null
  return {
    userId: account.id,
    providers: account.bindings.map((b) => b.identity.provider),
    ...(account.handle ? { handle: account.handle } : {}),
  }
}
