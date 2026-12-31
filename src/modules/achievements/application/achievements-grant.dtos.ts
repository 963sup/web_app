import { flag, numeric, one, readonlyList, shape, text } from '../../../shared/primitives/schema'
import type { Value } from '../../../shared/primitives/schema'

export const readAchievementListDto = shape({
  handle: text,
  badges: readonlyList(
    shape({
      slug: one('quickdraw', 'issue-closer'),
      title: text,
      subtitle: text,
      tone: one('amber', 'blue'),
      tier: numeric,
      progress: numeric,
      unlockedAt: numeric,
      milestones: readonlyList(shape({ threshold: numeric, label: text, reached: flag })),
    }),
  ),
})

export type AchievementListDto = Readonly<Value<typeof readAchievementListDto>>
export type AchievementBadgeDto = AchievementListDto['badges'][number]
