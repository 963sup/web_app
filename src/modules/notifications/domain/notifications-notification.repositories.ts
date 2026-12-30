import type { RepositoryId } from '../../../shared/kernel/repository-id'
import type { Notification, NotificationThreadKind } from './notifications-notification.aggregates'
import type { NotificationPreference } from './notifications-notification-preference.aggregates'
import type { ThreadSubscription } from './notifications-subscription.aggregates'

export type NotificationStore = {
  scan: (
    recipientId: string,
    after: { time: number; id: string } | undefined,
    limit: number,
  ) => Promise<Array<Notification>>
  unreadForRecipient: (recipientId: string) => Promise<Array<Notification>>
  byId: (recipientId: string, id: string) => Promise<Notification | undefined>
  byThread: (
    recipientId: string,
    threadKind: NotificationThreadKind,
    repositoryId: RepositoryId,
    threadNumber: number,
  ) => Promise<Notification | undefined>
  saveNotification: (notification: Notification) => void

  getSubscription: (key: string) => Promise<ThreadSubscription | undefined>
  listSubscriptionsByAccount: (accountId: string) => Promise<Array<ThreadSubscription>>
  listSubscriptionsForRepository: (repositoryId: RepositoryId) => Promise<Array<ThreadSubscription>>
  listSubscriptionsForThread: (
    threadKind: NotificationThreadKind,
    repositoryId: RepositoryId,
    threadNumber: number,
  ) => Promise<Array<ThreadSubscription>>
  saveSubscription: (subscription: ThreadSubscription) => void
  deleteSubscription: (key: string) => void

  getPreference: (accountId: string) => Promise<NotificationPreference | undefined>
  savePreference: (preference: NotificationPreference) => void
}
