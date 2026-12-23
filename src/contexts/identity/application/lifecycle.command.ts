import { unbind } from '../domain/account.aggregate'
import type { Account } from '../domain/account.aggregate'

export function lifecycle(account: Account, status: string): Account {
  if (status !== 'active' && status !== 'suspended') throw Error('Invalid status')
  return { ...account, status }
}
export function unlink(account: Account, key: string) {
  const item = account.bindings.find((b) => b.identity.key === key)
  if (!item) throw Error('Denied')
  return unbind(account, account.id, item.identity)
}
