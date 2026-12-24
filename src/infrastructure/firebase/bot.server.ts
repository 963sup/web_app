import type { Database, Transaction } from './admin.server'
import type {
  BotEnterpriseSlot,
  BotGroupContext,
  BotOrganizationSlot,
  BotProjectSlot,
  BotRepositorySlot,
  BotStore,
  BotTeamSlot,
} from '../../platform/execution/bot.port'

function safeDocKey(key: string) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw Error('Invalid bot key')
  return key
}

function asEnterpriseSlot(raw: unknown): BotEnterpriseSlot | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const v = raw as Partial<BotEnterpriseSlot>
  if (
    typeof v.slug === 'string' &&
    typeof v.boundBy === 'string' &&
    typeof v.updatedAt === 'number'
  ) {
    return { slug: v.slug, boundBy: v.boundBy, updatedAt: v.updatedAt }
  }
  return undefined
}

function asOrganizationSlot(raw: unknown): BotOrganizationSlot | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const v = raw as Partial<BotOrganizationSlot>
  if (
    typeof v.org === 'string' &&
    typeof v.boundBy === 'string' &&
    typeof v.updatedAt === 'number'
  ) {
    return { org: v.org, boundBy: v.boundBy, updatedAt: v.updatedAt }
  }
  return undefined
}

function asTeamSlot(raw: unknown): BotTeamSlot | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const v = raw as Record<string, unknown>
  if (
    v.kind === 'org' &&
    typeof v.org === 'string' &&
    typeof v.team === 'string' &&
    typeof v.boundBy === 'string' &&
    typeof v.updatedAt === 'number'
  ) {
    return {
      kind: 'org',
      org: v.org,
      team: v.team,
      boundBy: v.boundBy,
      updatedAt: v.updatedAt,
    }
  }
  if (
    v.kind === 'enterprise' &&
    typeof v.enterprise === 'string' &&
    typeof v.team === 'string' &&
    typeof v.boundBy === 'string' &&
    typeof v.updatedAt === 'number'
  ) {
    return {
      kind: 'enterprise',
      enterprise: v.enterprise,
      team: v.team,
      boundBy: v.boundBy,
      updatedAt: v.updatedAt,
    }
  }
  return undefined
}

function asProjectSlot(raw: unknown): BotProjectSlot | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const v = raw as Partial<BotProjectSlot>
  if (
    (v.ownerKind === 'personal' || v.ownerKind === 'organization') &&
    typeof v.ownerId === 'string' &&
    typeof v.ownerSlug === 'string' &&
    typeof v.number === 'number' &&
    Number.isSafeInteger(v.number) &&
    v.number > 0 &&
    typeof v.boundBy === 'string' &&
    typeof v.updatedAt === 'number'
  ) {
    return {
      ownerKind: v.ownerKind,
      ownerId: v.ownerId,
      ownerSlug: v.ownerSlug,
      number: v.number,
      boundBy: v.boundBy,
      updatedAt: v.updatedAt,
    }
  }
  return undefined
}

function asRepositorySlot(raw: unknown): BotRepositorySlot | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const v = raw as Partial<BotRepositorySlot>
  if (
    (v.ownerKind === 'personal' || v.ownerKind === 'organization') &&
    typeof v.ownerId === 'string' &&
    typeof v.ownerSlug === 'string' &&
    typeof v.repo === 'string' &&
    typeof v.boundBy === 'string' &&
    typeof v.updatedAt === 'number'
  ) {
    return {
      ownerKind: v.ownerKind,
      ownerId: v.ownerId,
      ownerSlug: v.ownerSlug,
      repo: v.repo,
      boundBy: v.boundBy,
      updatedAt: v.updatedAt,
    }
  }
  return undefined
}

export function botStore(db: Database, tx: Transaction): BotStore {
  const receipts = db.collection('botReceipts')
  const groups = db.collection('botGroups')
  return {
    async receipt(key, now) {
      const snapshot = await tx.get(receipts.doc(safeDocKey(key)))
      if (!snapshot.exists) return null
      const data = snapshot.data() as { reply?: unknown; expiresAtMs?: unknown } | undefined
      if (
        !data ||
        typeof data.reply !== 'string' ||
        typeof data.expiresAtMs !== 'number' ||
        data.expiresAtMs <= now
      )
        return null
      return data.reply
    },
    recordReceipt(key, reply, expiresAtMs) {
      tx.set(receipts.doc(safeDocKey(key)), {
        reply,
        expiresAtMs,
        expiresAt: new Date(expiresAtMs),
      })
    },
    async groupContext(key) {
      const snapshot = await tx.get(groups.doc(safeDocKey(key)))
      if (!snapshot.exists) return {}
      const data = snapshot.data()
      if (!data) return {}
      const legacyRepo = asRepositorySlot(data)
      if (legacyRepo) return { repository: legacyRepo }
      const context: BotGroupContext = {}
      const ent = asEnterpriseSlot(data.enterprise)
      if (ent) context.enterprise = ent
      const org = asOrganizationSlot(data.organization)
      if (org) context.organization = org
      const team = asTeamSlot(data.team)
      if (team) context.team = team
      const proj = asProjectSlot(data.project)
      if (proj) context.project = proj
      const repo = asRepositorySlot(data.repository)
      if (repo) context.repository = repo
      return context
    },
    saveGroupContext(key, context) {
      const clean: Record<string, unknown> = {}
      if (context.enterprise) clean.enterprise = context.enterprise
      if (context.organization) clean.organization = context.organization
      if (context.team) clean.team = context.team
      if (context.project) clean.project = context.project
      if (context.repository) clean.repository = context.repository
      const ref = groups.doc(safeDocKey(key))
      if (!Object.keys(clean).length) tx.delete(ref)
      else tx.set(ref, clean)
    },
    clearGroupContext(key) {
      tx.delete(groups.doc(safeDocKey(key)))
    },
  }
}
