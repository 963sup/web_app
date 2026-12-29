import type { IssueActivityEvent } from '../../issues/domain/issues-issue-activity.events'
import type { AchievementSlug } from './achievements-grant.aggregates'

/** Inclusive five-minute threshold for Quickdraw issue closure. */
export const QUICKDRAW_WINDOW_MS = 300_000

export type AchievementDefinition = Readonly<{
  slug: AchievementSlug
  title: string
  subtitle: string
  tone: 'amber' | 'blue'
  thresholds: ReadonlyArray<number>
  milestoneLabels: ReadonlyArray<string>
}>

const ACHIEVEMENT_CATALOG: ReadonlyArray<AchievementDefinition> = Object.freeze([
  Object.freeze({
    slug: 'quickdraw',
    title: 'Quickdraw',
    subtitle: '開啟後 5 分鐘內關閉議題',
    tone: 'amber',
    thresholds: Object.freeze([1]),
    milestoneLabels: Object.freeze(['開啟後 5 分鐘內關閉議題']),
  }),
  Object.freeze({
    slug: 'issue-closer',
    title: '議題終結者',
    subtitle: '持續關閉已解決的議題',
    tone: 'blue',
    thresholds: Object.freeze([2, 16, 128]),
    milestoneLabels: Object.freeze(['關閉 2 個議題', '關閉 16 個議題', '關閉 128 個議題']),
  }),
])

export function getAchievementDefinition(slug: AchievementSlug): AchievementDefinition {
  const found = ACHIEVEMENT_CATALOG.find((item) => item.slug === slug)
  if (!found) throw Error('Unknown achievement slug')
  return found
}

export type MatchedAchievement = Readonly<{
  slug: AchievementSlug
  entityKey: string
}>

/** Evaluates a single issue activity event against pure achievement rules. */
export function evaluateIssueActivityForAchievements(
  event: IssueActivityEvent,
): Array<MatchedAchievement> {
  if (
    event.type !== 'issues.state-changed' ||
    event.previousState !== 'open' ||
    event.issueState !== 'closed'
  ) {
    return []
  }

  const entityKey = event.repositoryId + '_' + event.issueNumber
  const matched: Array<MatchedAchievement> = [{ slug: 'issue-closer', entityKey }]

  if (typeof event.issueCreatedAt === 'number') {
    const elapsedMs = event.occurredAt - event.issueCreatedAt
    if (elapsedMs >= 0 && elapsedMs <= QUICKDRAW_WINDOW_MS) {
      matched.push({ slug: 'quickdraw', entityKey })
    }
  }

  return matched
}
