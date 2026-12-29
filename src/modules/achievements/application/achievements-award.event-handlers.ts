import type { IssueActivityEvent } from '../../issues/domain/issues-issue-activity.events'
import { uuidV4 } from '../../../shared/primitives/values'
import { advanceAchievementGrant } from '../domain/achievements-award.policies'
import {
  evaluateIssueActivityForAchievements,
  getAchievementDefinition,
} from '../domain/achievements-catalog.specifications'
import {
  achievementGrantKey,
  achievementReceiptKey,
  createAchievementReceipt,
} from '../domain/achievements-grant.aggregates'
import type { AchievementGrant, AchievementReceipt } from '../domain/achievements-grant.aggregates'
import type { AchievementStore } from '../domain/achievements-grant.repositories'

function isValidUuid(value: string): boolean {
  try {
    uuidV4(value)
    return true
  } catch {
    return false
  }
}

export async function handleIssueActivityForAchievements(
  store: AchievementStore,
  event: IssueActivityEvent,
  now: number,
): Promise<{ awarded: ReadonlyArray<AchievementGrant> }> {
  if (!isValidUuid(event.actor)) return { awarded: [] }
  const matches = evaluateIssueActivityForAchievements(event)
  if (!matches.length) return { awarded: [] }

  // Phase 1: execute all reads before any writes (Firestore transaction invariant).
  const loaded = await Promise.all(
    matches.map(async (match) => {
      const receiptKey = achievementReceiptKey(match.slug, event.actor, match.entityKey)
      const grantKey = achievementGrantKey(event.actor, match.slug)
      const [receipt, existingGrant] = await Promise.all([
        store.getReceipt(receiptKey),
        store.getGrant(grantKey),
      ])
      return { match, receiptKey, receipt, existingGrant }
    }),
  )

  const pendingReceipts: Array<AchievementReceipt> = []
  const pendingGrants: Array<AchievementGrant> = []

  for (const { match, receiptKey, receipt, existingGrant } of loaded) {
    if (receipt) continue
    const definition = getAchievementDefinition(match.slug)
    const nextGrant = advanceAchievementGrant(
      existingGrant,
      event.actor,
      match.slug,
      definition.thresholds,
      now,
    )
    pendingReceipts.push(
      createAchievementReceipt(receiptKey, event.eventId, event.actor, match.slug, now),
    )
    pendingGrants.push(nextGrant)
  }

  // Phase 2: commit all writes atomically.
  for (const receipt of pendingReceipts) store.saveReceipt(receipt)
  for (const grant of pendingGrants) store.saveGrant(grant)

  return { awarded: pendingGrants.filter((grant) => grant.tier > 0) }
}
