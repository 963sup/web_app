import {
  filterAccessibleNotifications,
  inboxList,
  unreadNotifications,
} from './notifications-notification.queries'
import type { NotificationInput } from './notifications-notification.queries'
import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import { repositoryId } from '../../../shared/kernel/repository-id'
import { uuidV4 } from '../../../shared/primitives/values'
import {
  markNotificationDone,
  markNotificationRead,
  markNotificationUnread,
  setSaved,
} from '../domain/notifications-notification.aggregates'
import {
  defaultNotificationPreference,
  updateNotificationPreference,
} from '../domain/notifications-notification-preference.aggregates'
import { canNotification } from '../domain/notifications-notification.policies'
import type { NotificationStore } from '../domain/notifications-notification.repositories'
import { canManagePreference } from '../domain/notifications-subscription.policies'

export async function notification(
  store: NotificationStore,
  repoAccess: AnyRepositoryAccess,
  actor: string,
  input: NotificationInput,
  now: number,
) {
  const actorId = uuidV4(actor)
  const targetAccountId = input.recipientId !== undefined ? uuidV4(input.recipientId) : actorId
  const { action } = input

  if (action === 'getPreferences') {
    if (!canManagePreference(actorId, targetAccountId)) throw Error('Denied')
    const stored = await store.getPreference(actorId)
    return stored ?? defaultNotificationPreference(actorId, now)
  }

  if (action === 'updatePreferences') {
    if (!canManagePreference(actorId, targetAccountId)) throw Error('Denied')
    if (!input.preferences || typeof input.preferences !== 'object') {
      throw Error('Invalid preferences')
    }
    const existing =
      (await store.getPreference(actorId)) ?? defaultNotificationPreference(actorId, now)
    const updated = updateNotificationPreference(existing, input.preferences, now)
    store.savePreference(updated)
    return updated
  }

  if (!canNotification(actorId, targetAccountId)) throw Error('Denied')

  if (action === 'list') return inboxList(store, repoAccess, actorId, input, now)
  if (action === 'unreadCount') return unreadNotifications(store, repoAccess, actor)

  if (action === 'markAllRead') {
    const scopeRepoId =
      input.repositoryId !== undefined ? repositoryId(input.repositoryId) : undefined
    const all = await store.unreadForRecipient(actorId)
    let updated = 0
    for (const item of await filterAccessibleNotifications(all, repoAccess)) {
      if (item.doneAt !== null || item.readAt !== null) continue
      if (scopeRepoId && item.repositoryId !== scopeRepoId) continue
      store.saveNotification(markNotificationRead(item, now))
      updated += 1
    }
    return { updated }
  }

  if (
    action === 'save' ||
    action === 'unsave' ||
    action === 'markRead' ||
    action === 'markUnread' ||
    action === 'markDone'
  ) {
    const ids = input.ids ?? (input.id ? [input.id] : [])
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 25 ||
      (input.ids !== undefined && input.id !== undefined)
    )
      throw Error('Invalid selection')
    const keys = ids.map((id) => uuidV4(id))
    if (new Set(keys).size !== keys.length) throw Error('Duplicate notification')
    const found = await Promise.all(keys.map((id) => store.byId(actorId, id)))
    const items = found.map((item) => {
      if (!item) throw Error('Not found')
      if (!canNotification(actorId, item.recipientId)) throw Error('Denied')
      return item
    })
    if ((await filterAccessibleNotifications(items, repoAccess)).length !== items.length)
      throw Error('Denied')
    if (
      action === 'markRead' &&
      input.expectedEvent !== undefined &&
      (items.length !== 1 ||
        items[0].sourceEventId !== input.expectedEvent ||
        items[0].readAt !== null ||
        items[0].doneAt !== null)
    )
      return { updated: 0 }
    const changes = items.map((item) => {
      if (action === 'save' || action === 'unsave') return setSaved(item, action === 'save')
      if (action === 'markRead') return markNotificationRead(item, now)
      if (action === 'markUnread') return markNotificationUnread(item, now)
      return markNotificationDone(item, now)
    })
    for (const change of changes) store.saveNotification(change)
    if (input.ids) return { updated: changes.length }
    const next = changes[0]
    return {
      id: next.id,
      saved: next.saved ?? false,
      unread: next.readAt === null,
      done: next.doneAt !== null,
      readAt: next.readAt,
      doneAt: next.doneAt,
    }
  }

  throw Error('Unknown operation')
}
