import type { AchievementListDto } from '../application/achievements-grant.dtos'
import { useQuery } from '@tanstack/react-query'
import { AchievementBadgesStrip } from './achievements-badge.components'
import { achievementsListQueryOptions } from './achievements-grant.query-options'

export function OwnerBadges({
  slug,
  achievement,
  onSelect,
  load,
}: {
  slug: string
  achievement?: string
  onSelect: (slug?: string) => void
  load: (input: { op: 'achievements'; target: string }) => Promise<AchievementListDto>
}) {
  const achievements = useQuery(
    achievementsListQueryOptions(
      slug,
      () => load({ op: 'achievements', target: slug }),
      typeof window !== 'undefined',
    ),
  )
  return (
    <>
      {achievements.data && achievements.data.badges.length > 0 && (
        <AchievementBadgesStrip
          owner={slug}
          badges={achievements.data.badges}
          selectedSlug={achievement}
          onSelect={onSelect}
        />
      )}
    </>
  )
}
