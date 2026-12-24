import type { Account } from '../domain/identity-account.aggregates'
import { accountId } from '../domain/identity-account-id.value-objects'
import type { AccountId } from '../domain/identity-account-id.value-objects'
import type { IdentitySessionPort } from '../ports/identity-session.ports'
import { lifecycle, unlink } from './identity-lifecycle.commands'

export type AccountLifecycleStore = {
  load: (id: AccountId) => Promise<Account | null>
  save: (account: Account) => void
  ownerOf: (key: string) => Promise<AccountId | null>
  release: (key: string) => void
}

export async function changeAccountStatus(
  accounts: AccountLifecycleStore,
  sessions: IdentitySessionPort,
  userId: string,
  status: 'active' | 'suspended',
  nowMs: number,
) {
  const account = await accounts.load(accountId(userId))
  if (!account) throw Error('Unknown account')
  if (account.status === status) return
  for (const entry of await sessions.list(userId, nowMs)) sessions.revoke(entry.key)
  accounts.save(lifecycle(account, status))
}

export async function handleAccountMethods(
  accounts: AccountLifecycleStore,
  sessions: IdentitySessionPort,
  actor: string,
  currentKey: string,
  op: 'methods' | 'unlink',
  id: string | undefined,
  nowMs: number,
) {
  const account = await accounts.load(accountId(actor))
  if (!account) throw Error('Denied')
  const methods = await Promise.all(
    account.bindings.map(async (b) => ({
      id: await sessions.digest(b.identity.key),
      provider: b.identity.provider,
      boundAt: b.boundAt,
    })),
  )
  if (op === 'methods') return methods
  if (
    !id ||
    !(await sessions.recentActor(currentKey, nowMs)) ||
    !methods.some((m) => m.id === id) ||
    (await accounts.ownerOf(id)) !== actor
  )
    throw Error('Denied')
  const updated = unlink(
    account,
    account.bindings[methods.findIndex((m) => m.id === id)].identity.key,
  )
  for (const entry of await sessions.list(actor, nowMs)) sessions.revoke(entry.key)
  accounts.release(id)
  accounts.save(updated)
  return { signedOut: true }
}

export async function handleAccountSessions(
  sessions: IdentitySessionPort,
  actor: string,
  currentKey: string,
  op: 'sessions' | 'logoutAll' | 'end',
  id: string | undefined,
  nowMs: number,
) {
  const entries = await sessions.list(actor, nowMs)
  if (op === 'sessions')
    return entries
      .filter((e) => e.active)
      .map((e) => ({
        id: e.key,
        current: currentKey === e.key,
        issued: e.issuedAtMs,
        expires: e.expiresAtMs,
      }))
  if (op === 'end' && !entries.some((e) => e.key === id)) throw Error('Denied')
  for (const e of entries) if (op === 'logoutAll' || id === e.key) sessions.revoke(e.key)
  return { signedOut: op === 'logoutAll' || id === currentKey }
}
