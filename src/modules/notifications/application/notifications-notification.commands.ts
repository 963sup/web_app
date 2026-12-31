import { threadSubscriptionKey } from '../domain/notifications-subscription.aggregates'
import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import { repositoryId } from '../../../shared/kernel/repository-id'
import { uuidV4 } from '../../../shared/primitives/values'
import {
  markNotificationDone,
  markNotificationRead,
  markNotificationUnread,
  setSaved,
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
  expectedEvent?: string
  id?: string
  recipientId?: string
  repositoryId?: string
  unreadOnly?: boolean
  ids?: Array<string>
  cursor?: unknown
  view?: string
  term?: string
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
  accessCache = new Map<string, Promise<boolean>>(),
): Promise<Array<Notification>> {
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

export async function unreadNotifications(
  store: NotificationStore,
  repoAccess: AnyRepositoryAccess,
  actor: string,
) {
  const actorId = uuidV4(actor)

  const all = await store.unreadForRecipient(actorId)
  const activeUnread = all.filter((item) => item.doneAt === null && item.readAt === null)
  const accessible = await filterAccessibleNotifications(activeUnread, repoAccess)
  return { unreadCount: accessible.length }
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
    const raw = input.cursor
    if (raw !== undefined && (typeof raw !== 'string' || !/^\d{1,16}:[a-f0-9-]{36}$/.test(raw)))
      throw Error('Invalid cursor')
    let after =
      typeof raw === 'string'
        ? { time: Number(raw.split(':')[0]), id: uuidV4(raw.split(':')[1]) }
        : undefined
    if (after && !Number.isSafeInteger(after.time)) throw Error('Invalid cursor')
    const grants = new Map<string, Promise<boolean>>()
    const accessible = await filterAccessibleNotifications(
      await store.unreadForRecipient(actorId),
      repoAccess,
      grants,
    )
    const unreadCount = accessible.filter(
      (item) => item.doneAt === null && item.readAt === null,
    ).length
    const term = input.term?.trim().toLowerCase()
    if (term && term.length > 80) throw Error('Invalid search')
    const watched = new Set(
      input.view === 'focused'
        ? (await store.listSubscriptionsByAccount(actorId))
            .filter((x) => x.scope === 'thread' && x.state === 'watching')
            .map((x) => x.key)
        : [],
    )
    const filtered: Array<Notification> = []
    const size = Math.max(25, limit + 1)
    const unread = input.unreadOnly
      ? accessible
          .filter(
            (x) =>
              !after || x.updatedAt < after.time || (x.updatedAt === after.time && x.id > after.id),
          )
          .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
      : null
    for (;;) {
      const batch = unread ?? (await store.scan(actorId, after, size))
      const matching = batch.filter((item) => {
        if (
          term &&
          ![item.title, item.summary, item.reason, item.ownerHandle + '/' + item.repoName].some(
            (value) => value.toLowerCase().includes(term),
          )
        )
          return false
        if (
          input.view === 'focused' &&
          (item.doneAt !== null ||
            (item.reason !== 'assign' &&
              item.reason !== 'mention' &&
              !item.authored &&
              !watched.has(
                threadSubscriptionKey(
                  actorId,
                  item.threadKind,
                  item.repositoryId,
                  item.threadNumber,
                ),
              )) ||
            item.activityAt < now - 30 * 86400000 ||
            item.activityAt > now)
        )
          return false
        if (input.view === 'done') return item.doneAt !== null
        if (input.view === 'saved' && (!item.saved || item.doneAt !== null)) return false
        if (!input.includeDone && item.doneAt !== null) return false
        if (input.unreadOnly && item.readAt !== null) return false
        return true
      })
      filtered.push(...(await filterAccessibleNotifications(matching, repoAccess, grants)))
      if (unread || filtered.length > limit || batch.length < size) break
      const last = batch[batch.length - 1]
      after = { time: last.updatedAt, id: last.id }
    }
    const last = filtered[limit - 1]
    return {
      unreadCount,
      hasMore: filtered.length > limit,
      nextCursor: filtered.length > limit ? String(last.updatedAt) + ':' + last.id : null,
      items: filtered.slice(0, limit).map((item) => ({
        id: item.id,
        sourceEventId: item.sourceEventId,
        saved: item.saved ?? false,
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

export async function repositorySubscriptions(
  store: NotificationStore,
  id: Parameters<NotificationStore['listSubscriptionsForRepository']>[0],
  actor: string,
) {
  const subscriptions = await store.listSubscriptionsForRepository(id)
  return {
    subscription: subscriptions.find((item) => item.accountId === actor)?.state ?? null,
    watchers: subscriptions.filter((item) => item.state === 'watching').length,
  }
}
