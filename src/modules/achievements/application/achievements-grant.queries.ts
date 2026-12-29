import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import { getAchievementDefinition } from '../domain/achievements-catalog.specifications'
import type { AchievementStore } from '../domain/achievements-grant.repositories'
import type { AchievementBadgeDto, AchievementListDto } from './achievements-grant.dtos'

export async function listAccountAchievements(
  store: AchievementStore,
  directory: UserDirectoryPort,
  rawTarget: unknown,
): Promise<AchievementListDto> {
  const target = await directory.resolveOwner(rawTarget)
  if (target.kind !== 'personal') throw Error('Only personal accounts have achievements')

  const grants = await store.listGrantsByAccount(target.targetId)
  const unlocked = grants
    .filter((grant) => grant.tier > 0 && grant.unlockedAt !== null)
    .sort((a, b) => (b.unlockedAt ?? 0) - (a.unlockedAt ?? 0))

  const badges: Array<AchievementBadgeDto> = unlocked.map((grant) => {
    const def = getAchievementDefinition(grant.slug)
    return {
      slug: def.slug,
      title: def.title,
      subtitle: def.subtitle,
      tone: def.tone,
      tier: grant.tier,
      progress: grant.progress,
      unlockedAt: grant.unlockedAt ?? grant.updatedAt,
      milestones: def.thresholds.map((threshold, index) => ({
        threshold,
        label: def.milestoneLabels[index] ?? String(threshold),
        reached: grant.progress >= threshold,
      })),
    }
  })

  return { handle: target.slug, badges }
}
