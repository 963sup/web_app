import { restoreIdentity } from './identity-external-identity.value-objects'
import { handle } from '../../../shared/primitives/handle'
import { invariant, timestamp } from '../../../shared/primitives/values'
import { binding } from './identity-binding.entities'
import { accountId } from './identity-account-id.value-objects'
import type { Handle } from '../../../shared/primitives/handle'
import type { Identity } from './identity-external-identity.value-objects'

type Id = ReturnType<typeof accountId>
export type Account = Readonly<{
  id: Id
  status: 'active' | 'suspended'
  registeredAt: number
  bindings: ReadonlyArray<ReturnType<typeof binding>>
  handle?: Handle
}>
export function register(id: Id, identity: Identity, now: number): Account {
  return { id, status: 'active', registeredAt: now, bindings: [binding(identity, now)] }
}
export function access(account: Account, actor: string) {
  return account.id === actor && account.status === 'active'
}
export function claimHandle(account: Account, actor: Id, raw: string): Account {
  if (!access(account, actor)) throw Error('Denied')
  return { ...account, handle: handle(raw) }
}
export function bind(account: Account, actor: Id, identity: Identity, now: number): Account {
  if (!access(account, actor) || now < account.registeredAt) throw Error('Denied')
  if (account.bindings.some((b) => b.identity.key === identity.key)) return account
  return { ...account, bindings: [...account.bindings, binding(identity, now)] }
}
export function unbind(account: Account, actor: Id, identity: Identity): Account {
  const bindings = account.bindings.filter((b) => b.identity.key !== identity.key)
  if (!access(account, actor) || !bindings.length) throw Error('Denied')
  return { ...account, bindings }
}

export function restoreAccount(id: string, row: Record<string, unknown>): Account {
  const { status, registeredAt, bindings, handle: rawHandle } = row
  invariant(
    row.id === id &&
      (status === 'active' || status === 'suspended') &&
      typeof registeredAt === 'number' &&
      Array.isArray(bindings) &&
      bindings.length > 0 &&
      (rawHandle === undefined || typeof rawHandle === 'string'),
  )
  const seen = new Set<string>()
  const restored: Account = {
    id: accountId(id),
    registeredAt: timestamp(registeredAt),
    status,
    bindings: bindings.map((item: unknown) => {
      invariant(
        item &&
          typeof item === 'object' &&
          'identity' in item &&
          'boundAt' in item &&
          typeof item.boundAt === 'number' &&
          item.boundAt >= registeredAt,
      )
      const identity = restoreIdentity(item.identity)
      invariant(!seen.has(identity.key))
      seen.add(identity.key)
      return binding(identity, timestamp(item.boundAt))
    }),
    ...(typeof rawHandle === 'string' ? { handle: handle(rawHandle) } : {}),
  }
  return restored
}
