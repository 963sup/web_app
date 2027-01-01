import type { Value } from '../../../shared/primitives/schema'
import {
  either,
  flag,
  list,
  nil,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

export const approvalTasks = list(
  shape({
    org: text,
    section: one('leave', 'timesheet', 'compensation', 'settlement'),
    count: numeric,
  }),
)
export type ApprovalTasks = Value<typeof approvalTasks>
export const readInboxView = shape({
  approvals: optional(approvalTasks),
  nextCursor: either(nil, text),
  unreadCount: numeric,
  items: list(
    shape({
      sourceEventId: text,
      id: text,
      reason: text,
      threadKind: one('issue', 'discussion'),
      ownerHandle: text,
      repoName: text,
      threadNumber: numeric,
      title: text,
      summary: text,
      unread: flag,
      saved: flag,
      done: flag,
      updatedAt: numeric,
      deepLinkPath: text,
    }),
  ),
})
export const readPreferenceView = shape({
  webEnabled: flag,
  lineEnabled: flag,
  telegramEnabled: flag,
  participatingOnly: flag,
  muteSelf: flag,
  quietHoursStart: either(nil, numeric),
  quietHoursEnd: either(nil, numeric),
})
export const readWatchersView = shape({
  count: numeric,
  items: list(shape({ accountId: text, handle: text, updatedAt: numeric })),
})
export const readSubscriptionView = shape({
  repository: either(nil, one('watching', 'participating', 'ignored')),
  thread: either(nil, one('watching', 'participating', 'ignored')),
  nextThread: either(nil, one('watching', 'ignored')),
})

export type InboxView = Value<typeof readInboxView>
export type PreferenceView = Value<typeof readPreferenceView>
export type WatchersView = Value<typeof readWatchersView>
type SubscriptionView = Value<typeof readSubscriptionView>
export type SubscriptionState = SubscriptionView['repository']
