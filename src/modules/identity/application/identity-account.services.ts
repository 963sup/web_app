import { handle } from '../../../shared/primitives/handle'
import {
  claimHandle,
  publicProfile,
  register,
  validatedPins,
} from '../domain/identity-account.aggregates'
import type { Identity } from '../domain/identity-external-identity.value-objects'
import type { HandleDirectoryStore } from './identity-directory.services'
import type { OrganizationLookupPort } from '../ports/identity-directory.ports'
import type { Account } from '../domain/identity-account.aggregates'
import { accountId } from '../domain/identity-account-id.value-objects'
import type { AccountId } from '../domain/identity-account-id.value-objects'
import { externalIdentity } from '../domain/identity-external-identity.value-objects'
import type { Action, VerifiedProof } from '../ports/identity-exchange.ports'
import type { IdentitySessionPort } from '../ports/identity-session.ports'
import { currentAccount } from './identity-current-account.queries'
import { exchangeAccount } from './identity-exchange.commands'
import { lifecycle, unlink } from './identity-lifecycle.commands'

export type AccountLifecycleStore = {
  load: (id: AccountId) => Promise<Account | null>
  save: (account: Account) => void
  ownerOf: (key: string) => Promise<AccountId | null>
  release: (key: string) => void
}

export type AccountExchangeStore = AccountLifecycleStore & {
  reserve: (proof: string) => Promise<void>
  claim: (key: string) => Promise<Parameters<typeof exchangeAccount>[0]>
  consume: (proof: string, userId: AccountId) => void
}

export async function loadCurrentAccountView(
  accounts: Pick<AccountLifecycleStore, 'load'>,
  userId: string,
) {
  return currentAccount(await accounts.load(accountId(userId)), userId)
}

export async function isEligibleAccount(
  accounts: Pick<AccountLifecycleStore, 'load'>,
  userId: string,
) {
  return Boolean(await loadCurrentAccountView(accounts, userId))
}

export async function exchangeIdentitySession(
  accounts: AccountExchangeStore,
  sessions: IdentitySessionPort,
  action: Action,
  input: VerifiedProof,
  previous: string | null,
  nowMs: number,
) {
  const identity = externalIdentity(input.provider, input.issuer, input.subject)
  const key = await sessions.digest(identity.key)
  const proof = await sessions.digest(JSON.stringify([identity.key, input.proof]))
  const old = previous ? await sessions.digest(previous) : null
  const actor = action === 'bind' && old ? await sessions.recentActor(old, nowMs) : null
  await accounts.reserve(proof)
  const repo = await accounts.claim(key)
  const userId = await exchangeAccount(repo, action, identity, actor, nowMs)
  accounts.consume(proof, userId)
  if (old) sessions.revoke(old)
  const token = await sessions.issue(userId, nowMs)
  return { userId, token }
}

export async function resolveActiveBotAccount(
  accounts: Pick<AccountLifecycleStore, 'load' | 'ownerOf'>,
  digest: (value: string) => Promise<string>,
  provider: 'line' | 'telegram',
  issuer: string,
  subject: string,
): Promise<AccountId | null> {
  const identity = externalIdentity(provider, issuer, subject)
  const key = await digest(identity.key)
  return (await loadActiveBoundAccount(accounts, identity, key))?.id ?? null
}

export async function loadActiveBoundAccount(
  accounts: Pick<AccountLifecycleStore, 'load' | 'ownerOf'>,
  identity: Identity,
  bindingKey: string,
) {
  const id = await accounts.ownerOf(bindingKey)
  if (!id) return null
  const account = await accounts.load(accountId(id))
  return account &&
    currentAccount(account, id) &&
    account.bindings.some((b) => b.identity.key === identity.key)
    ? { id, handle: account.handle }
    : null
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

export async function registerBotAccount(
  accounts: AccountExchangeStore & HandleDirectoryStore,
  lookupOrganization: OrganizationLookupPort,
  identity: Identity,
  bindingKey: string,
  rawHandle: string | null,
  now: number,
) {
  let nextHandle: ReturnType<typeof handle> | null = null
  if (rawHandle) {
    try {
      nextHandle = handle(rawHandle)
    } catch {
      return { kind: 'invalid' } as const
    }
  }
  const repo = await accounts.claim(bindingKey)
  if (repo.owner) {
    const existing = await accounts.load(accountId(repo.owner))
    if (!existing || !currentAccount(existing, repo.owner)) return { kind: 'inactive' } as const
    if (!nextHandle || existing.handle === nextHandle)
      return { kind: 'existing', handle: existing.handle } as const
    if ((await accounts.resolveHandle(nextHandle)) || (await lookupOrganization(nextHandle)))
      return { kind: 'taken', handle: nextHandle, existing: true } as const
    if (existing.handle) accounts.releaseHandle(existing.handle)
    accounts.claimHandle(nextHandle, 'user', existing.id)
    accounts.save(claimHandle(existing, accountId(existing.id), nextHandle))
    return { kind: 'updated', handle: nextHandle } as const
  }
  if (
    nextHandle &&
    ((await accounts.resolveHandle(nextHandle)) || (await lookupOrganization(nextHandle)))
  )
    return { kind: 'taken', handle: nextHandle, existing: false } as const
  const createdId = await exchangeAccount(repo, 'register', identity, null, now)
  if (nextHandle) {
    const id = accountId(createdId)
    accounts.claimHandle(nextHandle, 'user', createdId)
    accounts.save(claimHandle(register(id, identity, now), id, nextHandle))
  }
  return { kind: 'created', handle: nextHandle } as const
}

export async function loadAuthorizedAccountView(
  accounts: Pick<AccountLifecycleStore, 'load'>,
  authorize: (decide: (principal: { userId: string }) => Promise<boolean>) => Promise<unknown>,
): Promise<Awaited<ReturnType<typeof loadCurrentAccountView>>> {
  let view: Awaited<ReturnType<typeof loadCurrentAccountView>> = null
  const request = await authorize(async (principal) => {
    view = await loadCurrentAccountView(accounts, principal.userId)
    return view !== null
  })
  return request ? view : null
}

export async function syncPins(
  accounts: Pick<AccountLifecycleStore, 'load' | 'save'>,
  actor: string,
  local: unknown,
  removed: unknown,
) {
  const account = await accounts.load(accountId(actor))
  if (!account || !currentAccount(account, actor)) throw Error('Denied')
  const deleted = new Set(validatedPins(removed))
  const pins = [...new Set([...validatedPins(local), ...(account.pins ?? [])])].filter(
    (x) => !deleted.has(x),
  )
  if (pins.length > 20) throw Error('Too many shortcuts')
  accounts.save({ ...account, pins })
  return { pins }
}

export async function updatePublicProfile(
  accounts: Pick<AccountLifecycleStore, 'load' | 'save'>,
  actor: string,
  input: unknown,
) {
  const account = await accounts.load(accountId(actor))
  if (!account || !currentAccount(account, actor)) throw Error('Denied')
  const profile = publicProfile(input)
  accounts.save({ ...account, profile })
  return profile
}
