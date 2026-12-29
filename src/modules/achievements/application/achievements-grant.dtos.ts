type AchievementMilestoneDto = Readonly<{
  threshold: number
  label: string
  reached: boolean
}>

export type AchievementBadgeDto = Readonly<{
  slug: 'quickdraw' | 'issue-closer'
  title: string
  subtitle: string
  tone: 'amber' | 'blue'
  tier: number
  progress: number
  unlockedAt: number
  milestones: ReadonlyArray<AchievementMilestoneDto>
}>

export type AchievementListDto = Readonly<{
  handle: string
  badges: ReadonlyArray<AchievementBadgeDto>
}>
