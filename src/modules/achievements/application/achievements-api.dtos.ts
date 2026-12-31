import type { AchievementListDto } from './achievements-grant.dtos'
import { endpoint, flag, list, numeric, one, shape, text } from '../../../shared/primitives/schema'
import type { Check } from '../../../shared/primitives/schema'

const readAchievementListDto: Check<AchievementListDto> = shape({
  handle: text,
  badges: list(
    shape({
      slug: one('quickdraw', 'issue-closer'),
      title: text,
      subtitle: text,
      tone: one('amber', 'blue'),
      tier: numeric,
      progress: numeric,
      unlockedAt: numeric,
      milestones: list(shape({ threshold: numeric, label: text, reached: flag })),
    }),
  ),
})
const target = { target: text }
export const achievementsApi = {
  achievements: { '': endpoint(target, readAchievementListDto) },
}
