import { timestamp, uuidV4 } from '../../../shared/primitives/values'

/** Directed follow edge from {@link followerId} to {@link followeeId}. */
export type FollowEdge = Readonly<{
  id: string
  followerId: string
  followeeId: string
  createdAt: number
}>

/** Materialized follower/following counts owned by the Social context. */
export type SocialCounter = Readonly<{
  accountId: string
  followerCount: number
  followingCount: number
  updatedAt: number
}>

/** Deterministic edge key guaranteeing at most one follow edge per pair. */
export function followEdgeId(followerId: string, followeeId: string): string {
  return uuidV4(followerId) + '_' + uuidV4(followeeId)
}

export function createFollowEdge(followerId: string, followeeId: string, now: number): FollowEdge {
  const from = uuidV4(followerId)
  const to = uuidV4(followeeId)
  return Object.freeze({
    id: from + '_' + to,
    followerId: from,
    followeeId: to,
    createdAt: timestamp(now),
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

export function restoreFollowEdge(raw: unknown): FollowEdge {
  if (!raw || typeof raw !== 'object') throw Error('Invalid follow edge')
  const record = raw as Record<string, unknown>
  const followerId = parseUuid(record.followerId, 'followerId')
  const followeeId = parseUuid(record.followeeId, 'followeeId')
  return Object.freeze({
    id: followerId + '_' + followeeId,
    followerId,
    followeeId,
    createdAt: parseTimestamp(record.createdAt, 'createdAt'),
  })
}

function nonNegativeInt(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw Error('Invalid social counter')
  return parsed
}

export function emptySocialCounter(accountId: string, now: number): SocialCounter {
  return Object.freeze({
    accountId: uuidV4(accountId),
    followerCount: 0,
    followingCount: 0,
    updatedAt: timestamp(now),
  })
}

export function adjustSocialCounter(
  counter: SocialCounter,
  delta: Readonly<{ followerDelta?: number; followingDelta?: number }>,
  now: number,
): SocialCounter {
  const nextFollowers = Math.max(0, counter.followerCount + (delta.followerDelta ?? 0))
  const nextFollowing = Math.max(0, counter.followingCount + (delta.followingDelta ?? 0))
  return Object.freeze({
    accountId: counter.accountId,
    followerCount: nonNegativeInt(nextFollowers),
    followingCount: nonNegativeInt(nextFollowing),
    updatedAt: timestamp(now),
  })
}

export function restoreSocialCounter(raw: unknown): SocialCounter {
  if (!raw || typeof raw !== 'object') throw Error('Invalid social counter')
  const record = raw as Record<string, unknown>
  return Object.freeze({
    accountId: parseUuid(record.accountId, 'accountId'),
    followerCount: nonNegativeInt(record.followerCount),
    followingCount: nonNegativeInt(record.followingCount),
    updatedAt: parseTimestamp(record.updatedAt, 'updatedAt'),
  })
}
