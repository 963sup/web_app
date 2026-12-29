import { timestamp, uuidV4 } from '../../../shared/primitives/values'

export type AchievementSlug = 'quickdraw' | 'issue-closer'

export type AchievementGrant = Readonly<{
  key: string
  accountId: string
  slug: AchievementSlug
  tier: number
  progress: number
  unlockedAt: number | null
  updatedAt: number
}>

export type AchievementReceipt = Readonly<{
  key: string
  eventId: string
  accountId: string
  slug: AchievementSlug
  processedAt: number
}>

const validSlugs = new Set<string>(['quickdraw', 'issue-closer'])

function parseSlug(raw: unknown): AchievementSlug {
  if (typeof raw !== 'string' || !validSlugs.has(raw)) throw Error('Invalid achievement slug')
  return raw as AchievementSlug
}

function nonNegativeInt(raw: unknown): number {
  const parsed = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw Error('Invalid achievement counter')
  return parsed
}

export function achievementGrantKey(accountId: string, slug: AchievementSlug): string {
  return uuidV4(accountId) + '_' + parseSlug(slug)
}

export function achievementReceiptKey(
  slug: AchievementSlug,
  accountId: string,
  entityKey: string,
): string {
  const sanitized = entityKey.replaceAll('/', '_').replaceAll('\0', '').slice(0, 120)
  return parseSlug(slug) + '_' + uuidV4(accountId) + '_' + sanitized
}

export function createAchievementReceipt(
  key: string,
  eventId: string,
  accountId: string,
  slug: AchievementSlug,
  now: number,
): AchievementReceipt {
  if (!key || !eventId) throw Error('Invalid achievement receipt')
  return Object.freeze({
    key,
    eventId,
    accountId: uuidV4(accountId),
    slug: parseSlug(slug),
    processedAt: timestamp(now),
  })
}

function parseUuid(value: unknown, label: string): string {
  if (typeof value !== 'string') throw Error('Invalid ' + label)
  return uuidV4(value)
}

function parseTimestamp(value: unknown, label: string): number {
  if (typeof value !== 'number') throw Error('Invalid ' + label)
  return timestamp(value)
}

export function restoreAchievementGrant(raw: unknown): AchievementGrant {
  if (!raw || typeof raw !== 'object') throw Error('Invalid achievement grant')
  const record = raw as Record<string, unknown>
  const accountId = parseUuid(record.accountId, 'accountId')
  const slug = parseSlug(record.slug)
  const unlockedAt =
    record.unlockedAt === null || record.unlockedAt === undefined
      ? null
      : parseTimestamp(record.unlockedAt, 'unlockedAt')
  return Object.freeze({
    key: achievementGrantKey(accountId, slug),
    accountId,
    slug,
    tier: nonNegativeInt(record.tier),
    progress: nonNegativeInt(record.progress),
    unlockedAt,
    updatedAt: parseTimestamp(record.updatedAt, 'updatedAt'),
  })
}

export function restoreAchievementReceipt(raw: unknown): AchievementReceipt {
  if (!raw || typeof raw !== 'object') throw Error('Invalid achievement receipt')
  const record = raw as Record<string, unknown>
  if (typeof record.key !== 'string' || !record.key) throw Error('Invalid achievement receipt key')
  if (typeof record.eventId !== 'string' || !record.eventId)
    throw Error('Invalid achievement receipt eventId')
  return Object.freeze({
    key: record.key,
    eventId: record.eventId,
    accountId: parseUuid(record.accountId, 'accountId'),
    slug: parseSlug(record.slug),
    processedAt: parseTimestamp(record.processedAt, 'processedAt'),
  })
}
