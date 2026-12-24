import type { AnyRepositoryAccess } from '../../collaboration/application/collaboration-repository-access.ports'
import { repositoryId } from '../../../shared/kernel/repository-id'
import { uuidV4 } from '../../../shared/primitives/values'
import {
  markNotificationDone,
  markNotificationRead,
  markNotificationUnread,
} from '../domain/notifications-notification.aggregates'
import type { Notification } from '../domain/notifications-notification.aggregates'
import {
  defaultNotificationPreference,
  updateNotificationPreference,
} from '../domain/notifications-notification-preference.aggregates'
import type { NotificationPreferencePatch } from '../domain/notifications-notification-preference.aggregates'
import {
  canNotification,
  defaultInboxPageLimit,
  maxInboxPageLimit,
  notificationDeepLinkPath,
} from '../domain/notifications-notification.policies'
import type { NotificationStore } from '../domain/notifications-notification.repositories'
import { canManagePreference } from '../domain/notifications-subscription.policies'

export type NotificationInput = {
  action?: string
  id?: string
  recipientId?: string
  repositoryId?: string
  unreadOnly?: boolean
  includeDone?: boolean
  limit?: number
  preferences?: NotificationPreferencePatch
}

function parseLimit(raw?: number): number {
  if (raw === undefined) return defaultInboxPageLimit
  if (!Number.isSafeInteger(raw) || raw < 1 || raw > maxInboxPageLimit) {
    throw Error('Invalid limit')
  }
  return raw
}

async function filterAccessibleNotifications(
  items: ReadonlyArray<Notification>,
  repoAccess: AnyRepositoryAccess,
): Promise<Array<Notification>> {
  const accessCache = new Map<string, Promise<boolean>>()
  const visible: Array<Notification> = []
  for (const item of items) {
    const cacheKey =
      item.ownerKind + ':' + item.ownerId + ':' + item.repoName + ':' + item.repositoryId
    let allowedPromise = accessCache.get(cacheKey)
    if (!allowedPromise) {
      allowedPromise = repoAccess(item.ownerKind, item.ownerId, item.repoName)
        .then((access) => access.repositoryId === item.repositoryId)
        .catch(() => false)
      accessCache.set(cacheKey, allowedPromise)
    }
    if (await allowedPromise) visible.push(item)
  }
  return visible
}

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

  if (action === 'list') {
    const limit = parseLimit(input.limit)
    const all = await store.listForRecipient(actorId)
    const accessible = await filterAccessibleNotifications(all, repoAccess)
    const unreadCount = accessible.filter(
      (item) => item.doneAt === null && item.readAt === null,
    ).length
    const filtered = accessible
      .filter((item) => {
        if (!input.includeDone && item.doneAt !== null) return false
        if (input.unreadOnly && item.readAt !== null) return false
        return true
      })
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit)
    return {
      unreadCount,
      items: filtered.map((item) => ({
        id: item.id,
        reason: item.reason,
        threadKey: item.threadKey,
        threadKind: item.threadKind,
        repositoryId: item.repositoryId,
        ownerHandle: item.ownerHandle,
        repoName: item.repoName,
        threadNumber: item.threadNumber,
        title: item.title,
        summary: item.summary,
        actor: item.actor,
        unread: item.readAt === null,
        done: item.doneAt !== null,
        readAt: item.readAt,
        doneAt: item.doneAt,
        updatedAt: item.updatedAt,
        deepLinkPath: notificationDeepLinkPath(item),
      })),
    }
  }

  if (action === 'unreadCount') {
    const all = await store.listForRecipient(actorId)
    const activeUnread = all.filter((item) => item.doneAt === null && item.readAt === null)
    const accessible = await filterAccessibleNotifications(activeUnread, repoAccess)
    return { unreadCount: accessible.length }
  }

  if (action === 'markAllRead') {
    const scopeRepoId =
      input.repositoryId !== undefined ? repositoryId(input.repositoryId) : undefined
    const all = await store.listForRecipient(actorId)
    let updated = 0
    for (const item of all) {
      if (item.doneAt !== null || item.readAt !== null) continue
      if (scopeRepoId && item.repositoryId !== scopeRepoId) continue
      store.saveNotification(markNotificationRead(item, now))
      updated += 1
    }
    return { updated }
  }

  if (action === 'markRead' || action === 'markUnread' || action === 'markDone') {
    if (!input.id) throw Error('Invalid notification ID')
    const existing = await store.byId(actorId, uuidV4(input.id))
    if (!existing) throw Error('Not found')
    if (!canNotification(actorId, existing.recipientId)) throw Error('Denied')
    const next =
      action === 'markRead'
        ? markNotificationRead(existing, now)
        : action === 'markUnread'
          ? markNotificationUnread(existing, now)
          : markNotificationDone(existing, now)
    store.saveNotification(next)
    return {
      id: next.id,
      unread: next.readAt === null,
      done: next.doneAt !== null,
      readAt: next.readAt,
      doneAt: next.doneAt,
    }
  }

  throw Error('Unknown operation')
}
