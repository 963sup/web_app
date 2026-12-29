import type { AchievementGrant, AchievementReceipt } from './achievements-grant.aggregates'

export type AchievementStore = {
  getGrant: (key: string) => Promise<AchievementGrant | undefined>
  listGrantsByAccount: (accountId: string) => Promise<Array<AchievementGrant>>
  saveGrant: (grant: AchievementGrant) => void
  getReceipt: (key: string) => Promise<AchievementReceipt | undefined>
  saveReceipt: (receipt: AchievementReceipt) => void
}
