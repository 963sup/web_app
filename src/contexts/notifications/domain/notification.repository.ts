import type { RepositoryId } from '../../../shared/kernel/repository-id'
import type { Notification, NotificationThreadKind } from './notification.aggregate'
import type { NotificationPreference } from './notification-preference.aggregate'
import type { ThreadSubscription } from './subscription.aggregate'

export type NotificationStore = {
  listForRecipient: (recipientId: string) => Promise<Array<Notification>>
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
