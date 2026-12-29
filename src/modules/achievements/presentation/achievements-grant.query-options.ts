import { queryOptions } from '@tanstack/react-query'
import type { AchievementListDto } from '../application/achievements-grant.dtos'

const achievementQueryKeys = {
  all: ['workspace', 'achievements'] as const,
  byOwner: (owner: string) => ['workspace', 'achievements', owner] as const,
}

export function achievementsListQueryOptions(
  owner: string,
  fetcher: () => Promise<AchievementListDto>,
  enabled = true,
) {
  return queryOptions({
    queryKey: achievementQueryKeys.byOwner(owner),
    queryFn: fetcher,
    enabled: Boolean(owner) && enabled,
  })
}
