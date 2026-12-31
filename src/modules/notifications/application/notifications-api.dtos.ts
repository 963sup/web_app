import {
  readInboxView,
  readPreferenceView,
  readSubscriptionView,
  readWatchersView,
} from './notifications-workspace.dtos'
import type { Commands } from '../../../shared/primitives/schema'
import {
  either,
  endpoint,
  flag,
  list,
  nil,
  numeric,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

const repo = { owner: text, repo: text }
const number = either(numeric, text)
const optionalText = optional(text)
const stringList = list(text)
const preferences = shape(
  {
    webEnabled: optional(flag),
    lineEnabled: optional(flag),
    telegramEnabled: optional(flag),
    participatingOnly: optional(flag),
    muteSelf: optional(flag),
    quietHoursStart: optional(either(numeric, nil)),
    quietHoursEnd: optional(either(numeric, nil)),
  },
  true,
)
const notify = { id: optionalText, ids: optional(stringList), expectedEvent: optionalText }
const updated = shape({ updated: numeric })
const notificationResult = either(
  updated,
  shape({ id: text, saved: flag, done: flag, unread: flag }),
)
const subscription = { ...repo, threadKind: optionalText, threadNumber: optional(number) }
const subscribed = shape({ key: text, state: text })
export const notificationsApi = {
  notification: {
    list: endpoint(
      {
        view: optionalText,
        repositoryId: optionalText,
        cursor: optionalText,
        term: optionalText,
        unreadOnly: optional(flag),
        includeDone: optional(flag),
        limit: optional(numeric),
      },
      readInboxView,
    ),
    getPreferences: endpoint({}, readPreferenceView),
    updatePreferences: endpoint({ preferences }, readPreferenceView),
    unreadCount: endpoint({}, shape({ unreadCount: numeric })),
    markAllRead: endpoint({ repositoryId: optionalText }, updated),
    save: endpoint(notify, notificationResult),
    unsave: endpoint(notify, notificationResult),
    markRead: endpoint(notify, notificationResult),
    markUnread: endpoint(notify, notificationResult),
    markDone: endpoint(notify, notificationResult),
  },
  subscription: {
    list: endpoint(
      {},
      shape({ items: list(shape({ key: text, state: text, repositoryId: text })) }),
    ),
    get: endpoint(subscription, readSubscriptionView),
    watchers: endpoint(repo, readWatchersView),
    setRepository: endpoint({ ...repo, state: text }, subscribed),
    setThread: endpoint(
      { ...repo, threadKind: text, threadNumber: number, state: text },
      subscribed,
    ),
    unsubscribe: endpoint(subscription, shape({ removed: flag, key: text })),
  },
}
export type InboxCommand = Commands<
  typeof notificationsApi.notification,
  never,
  'save' | 'unsave' | 'markRead' | 'markUnread' | 'markDone' | 'markAllRead'
>
