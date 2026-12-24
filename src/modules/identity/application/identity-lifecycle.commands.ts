import { unbind } from '../domain/identity-account.aggregates'
import type { Account } from '../domain/identity-account.aggregates'

export function lifecycle(account: Account, status: string): Account {
  if (status !== 'active' && status !== 'suspended') throw Error('Invalid status')
  return { ...account, status }
}
export function unlink(account: Account, key: string) {
  const item = account.bindings.find((b) => b.identity.key === key)
  if (!item) throw Error('Denied')
  return unbind(account, account.id, item.identity)
}
