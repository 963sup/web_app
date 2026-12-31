import { handle } from '../../../shared/primitives/handle'
import { uuidV4 } from '../../../shared/primitives/values'
import { claimHandle } from '../domain/identity-account.aggregates'
import type { Account } from '../domain/identity-account.aggregates'
import { accountId } from '../domain/identity-account-id.value-objects'
import type { AccountId } from '../domain/identity-account-id.value-objects'
import type {
  OrganizationLookupPort,
  ReserveOrganizationHandle,
  UserDirectoryPort,
} from '../ports/identity-directory.ports'

export type HandleDirectoryStore = {
  load: (id: AccountId) => Promise<Account | null>
  save: (account: Account) => void
  resolveHandle: (
    slug: string,
  ) => Promise<{ kind: 'user' | 'organization'; targetId: string } | null>
  claimHandle: (slug: string, kind: 'user' | 'organization', targetId: string) => void
  releaseHandle: (slug: string) => void
}

function extractMentionHandles(text?: string): Array<string> {
  if (!text) return []
  const matches = new Set<string>()
  const regex = /(?:^|[\s(])@([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)/gi
  for (const match of text.matchAll(regex)) {
    const raw = match[1]
    if (raw) matches.add(raw.toLowerCase())
  }
  return [...matches]
}

export function createUserDirectory(
  accounts: HandleDirectoryStore,
  lookupOrganization: OrganizationLookupPort,
): UserDirectoryPort {
  const labelCache = new Map<string, string>()

  return {
    async displayUser(uid: string) {
      if (uid === '00000000-0000-4000-8000-000000000001') return 'Actions Bot'
      const cached = labelCache.get(uid)
      if (cached) return cached
      const acc = await accounts.load(accountId(uid))
      const label = acc?.handle ? '@' + acc.handle : uid
      labelCache.set(uid, label)
      return label
    },

    async resolveOwner(raw: unknown) {
      if (typeof raw !== 'string') throw Error('Not found')
      const trimmed = raw.trim()
      if (!trimmed) throw Error('Not found')
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(trimmed)) {
        const found = await accounts.load(accountId(trimmed))
        if (!found || found.status !== 'active') throw Error('Not found')
        return {
          kind: 'personal' as const,
          targetId: found.id,
          slug: found.handle ?? found.id,
        }
      }
      const normalized = handle(trimmed)
      const entry = await accounts.resolveHandle(normalized)
      if (entry) {
        if (entry.kind === 'user') {
          const found = await accounts.load(accountId(entry.targetId))
          if (!found || found.status !== 'active') throw Error('Not found')
        }
        return {
          kind: entry.kind === 'organization' ? ('organization' as const) : ('personal' as const),
          targetId: entry.targetId,
          slug: normalized,
        }
      }
      const legacyOrg = await lookupOrganization(normalized)
      if (legacyOrg) {
        return {
          kind: 'organization' as const,
          targetId: legacyOrg.org,
          slug: legacyOrg.org,
        }
      }
      throw Error('Not found')
    },

    async resolveUserTarget(raw?: unknown) {
      if (typeof raw !== 'string') return ''
      const value = raw.trim()
      if (!value) return ''
      try {
        return uuidV4(value)
      } catch {
        const entry = await accounts.resolveHandle(handle(value))
        if (!entry || entry.kind !== 'user') throw Error('Unknown user')
        return entry.targetId
      }
    },

    async resolveMentions(text?: string) {
      const slugs = extractMentionHandles(text)
      const ids: Array<string> = []
      for (const slug of slugs) {
        try {
          const entry = await accounts.resolveHandle(handle(slug))
          if (entry?.kind === 'user') ids.push(entry.targetId)
        } catch {
          // ignore reserved or invalid handle tokens in prose
        }
      }
      return ids
    },
  }
}

export function organizationHandles(
  accounts: Pick<HandleDirectoryStore, 'resolveHandle' | 'claimHandle'>,
): ReserveOrganizationHandle {
  return async (slug) => {
    const key = handle(slug)
    if (await accounts.resolveHandle(key)) throw Error('Already exists')
    accounts.claimHandle(key, 'organization', key)
  }
}

export async function claimUserHandle(
  accounts: HandleDirectoryStore,
  lookupOrganization: OrganizationLookupPort,
  actor: string,
  rawHandle: unknown,
): Promise<{ handle: string }> {
  const account = await accounts.load(accountId(actor))
  if (!account || typeof rawHandle !== 'string') throw Error('Denied')
  const nextHandle = handle(rawHandle)
  if (account.handle === nextHandle) return { handle: nextHandle }
  const taken =
    (await accounts.resolveHandle(nextHandle)) || Boolean(await lookupOrganization(nextHandle))
  if (taken) throw Error('Handle already taken')
  if (account.handle) accounts.releaseHandle(account.handle)
  accounts.claimHandle(nextHandle, 'user', actor)
  accounts.save(claimHandle(account, accountId(actor), nextHandle))
  return { handle: nextHandle }
}
