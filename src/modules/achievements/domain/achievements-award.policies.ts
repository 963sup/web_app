import { timestamp, uuidV4 } from '../../../shared/primitives/values'
import { achievementGrantKey } from './achievements-grant.aggregates'
import type { AchievementGrant, AchievementSlug } from './achievements-grant.aggregates'

/** Resolves the highest reached milestone tier (0 when locked). */
function resolveAchievementTier(progress: number, thresholds: ReadonlyArray<number>): number {
  let tier = 0
  for (const threshold of thresholds) {
    if (progress >= threshold) tier += 1
  }
  return tier
}

/** Advances achievement progress monotonically; tiers and first unlock timestamp never regress. */
export function advanceAchievementGrant(
  existing: AchievementGrant | undefined,
  accountId: string,
  slug: AchievementSlug,
  thresholds: ReadonlyArray<number>,
  now: number,
): AchievementGrant {
  const id = uuidV4(accountId)
  const at = timestamp(now)
  const progress = (existing?.progress ?? 0) + 1
  const nextTier = Math.max(existing?.tier ?? 0, resolveAchievementTier(progress, thresholds))
  const unlockedAt =
    existing?.unlockedAt !== null && existing?.unlockedAt !== undefined
      ? existing.unlockedAt
      : nextTier > 0
        ? at
        : null

  return Object.freeze({
    key: achievementGrantKey(id, slug),
    accountId: id,
    slug,
    tier: nextTier,
    progress,
    unlockedAt,
    updatedAt: at,
  })
}
