import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import {
  notificationDocKey,
  restoreNotification,
} from '../domain/notifications-notification.aggregates'
import { restoreNotificationPreference } from '../domain/notifications-notification-preference.aggregates'
import type { NotificationStore } from '../domain/notifications-notification.repositories'
import { restoreSubscription } from '../domain/notifications-subscription.aggregates'

export function notificationStore(db: Database, tx: Transaction): NotificationStore {
  const notifications = db.collection('notifications')
  const subscriptions = db.collection('notificationSubscriptions')
  const preferences = db.collection('notificationPreferences')

  return {
    async scan(recipientId, after, limit) {
      const q = notifications
        .where('recipientId', '==', recipientId)
        .orderBy('updatedAt', 'desc')
        .orderBy('id', 'asc')
        .limit(limit)
      return (await tx.get(after ? q.startAfter(after.time, after.id) : q)).docs.map((doc) =>
        requiredSnapshot(doc, restoreNotification),
      )
    },
    async unreadForRecipient(recipientId) {
      return (
        await tx.get(
          notifications.where('recipientId', '==', recipientId).where('readAt', '==', null),
        )
      ).docs.map((doc) => requiredSnapshot(doc, restoreNotification))
    },
    async byId(recipientId, id) {
      const snap = await tx.get(
        notifications.where('recipientId', '==', recipientId).where('id', '==', id),
      )
      return snap.docs.length > 0 ? requiredSnapshot(snap.docs[0], restoreNotification) : undefined
    },
    async byThread(recipientId, threadKind, repoId, threadNumber) {
      const key = notificationDocKey(recipientId, threadKind, repoId, threadNumber)
      return readSnapshot(await tx.get(notifications.doc(key)), restoreNotification)
    },
    saveNotification(value) {
      const key = notificationDocKey(
        value.recipientId,
        value.threadKind,
        value.repositoryId,
        value.threadNumber,
      )
      tx.set(notifications.doc(key), value)
    },

    async getSubscription(key) {
      return readSnapshot(await tx.get(subscriptions.doc(key)), restoreSubscription)
    },
    async listSubscriptionsByAccount(accountId) {
      return (await tx.get(subscriptions.where('accountId', '==', accountId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreSubscription),
      )
    },
    async listSubscriptionsForRepository(repoId) {
      return (
        await tx.get(
          subscriptions.where('repositoryId', '==', repoId).where('scope', '==', 'repository'),
        )
      ).docs.map((doc) => requiredSnapshot(doc, restoreSubscription))
    },
    async listSubscriptionsForThread(threadKind, repoId, threadNumber) {
      return (
        await tx.get(
          subscriptions
            .where('repositoryId', '==', repoId)
            .where('scope', '==', 'thread')
            .where('threadKind', '==', threadKind)
            .where('threadNumber', '==', threadNumber),
        )
      ).docs.map((doc) => requiredSnapshot(doc, restoreSubscription))
    },
    saveSubscription(value) {
      tx.set(subscriptions.doc(value.key), value)
    },
    deleteSubscription(key) {
      tx.delete(subscriptions.doc(key))
    },

    async getPreference(accountId) {
      return readSnapshot(await tx.get(preferences.doc(accountId)), restoreNotificationPreference)
    },
    savePreference(value) {
      tx.set(preferences.doc(value.accountId), value)
    },
  }
}
