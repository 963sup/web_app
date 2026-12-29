import { handleIssueActivityForAchievements } from '../application/achievements-award.event-handlers'

export async function fanoutAchievementActivity(
  store: Parameters<typeof handleIssueActivityForAchievements>[0],
  issueEvents: ReadonlyArray<Parameters<typeof handleIssueActivityForAchievements>[1]>,
  now: number,
) {
  for (const event of issueEvents) {
    await handleIssueActivityForAchievements(store, event, now)
  }
}
