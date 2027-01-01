import { capabilities } from '../../src/modules/authorization/policy'
import { describe, expect, test } from 'vitest'
import type {
  RepositoryAssigneeEligibility,
  RepositoryAuthorization,
} from '../../src/modules/authorization/contracts'
import type { DiscussionActivityEvent } from '../../src/modules/discussions/domain/discussions-discussion-activity.events'
import type {
  AccountChannelInfo,
  AccountChannelLookup,
} from '../../src/modules/identity/ports/identity-channel-binding.ports'
import type { IssueActivityEvent } from '../../src/modules/issues/domain/issues-issue-activity.events'
import { handleActivity } from '../../src/modules/notifications/application/notifications-activity.event-handlers'
import { notification } from '../../src/modules/notifications/application/notifications-notification.commands'
import { subscription } from '../../src/modules/notifications/application/notifications-subscription.commands'
import {
  notificationDocKey,
  restoreNotification,
} from '../../src/modules/notifications/domain/notifications-notification.aggregates'
import type { Notification } from '../../src/modules/notifications/domain/notifications-notification.aggregates'
import {
  defaultNotificationPreference,
  restoreNotificationPreference,
} from '../../src/modules/notifications/domain/notifications-notification-preference.aggregates'
import type { NotificationPreference } from '../../src/modules/notifications/domain/notifications-notification-preference.aggregates'
import {
  isInQuietHours,
  resolveNotificationReason,
} from '../../src/modules/notifications/domain/notifications-notification.policies'
import type { NotificationStore } from '../../src/modules/notifications/domain/notifications-notification.repositories'
import {
  restoreSubscription,
  setThreadSubscription,
} from '../../src/modules/notifications/domain/notifications-subscription.aggregates'
import type { ThreadSubscription } from '../../src/modules/notifications/domain/notifications-subscription.aggregates'
import type { OutboxEvent, OutboxWriter } from '../../src/platform/execution/outbox.contract'
import { repositoryId } from '../../src/shared/kernel/repository-id'

function memoryNotifications(): NotificationStore {
  const notifications = new Map<string, Notification>()
  const subscriptions = new Map<string, ThreadSubscription>()
  const preferences = new Map<string, NotificationPreference>()

  return {
    scan(recipientId, after, limit) {
      return Promise.resolve(
        [...notifications.values()]
          .filter(
            (n) =>
              n.recipientId === recipientId &&
              (!after ||
                n.updatedAt < after.time ||
                (n.updatedAt === after.time && n.id > after.id)),
          )
          .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
          .slice(0, limit),
      )
    },
    unreadForRecipient(recipientId) {
      return Promise.resolve(
        [...notifications.values()].filter((n) => n.recipientId === recipientId),
      )
    },
    byId(recipientId, id) {
      return Promise.resolve(
        [...notifications.values()].find((n) => n.recipientId === recipientId && n.id === id),
      )
    },
    byThread(recipientId, threadKind, repoId, threadNumber) {
      return Promise.resolve(
        notifications.get(notificationDocKey(recipientId, threadKind, repoId, threadNumber)),
      )
    },
    saveNotification(value) {
      notifications.set(
        notificationDocKey(
          value.recipientId,
          value.threadKind,
          value.repositoryId,
          value.threadNumber,
        ),
        value,
      )
    },

    getSubscription(key) {
      return Promise.resolve(subscriptions.get(key))
    },
    listSubscriptionsByAccount(accountId) {
      return Promise.resolve([...subscriptions.values()].filter((s) => s.accountId === accountId))
    },
    listSubscriptionsForRepository(repoId) {
      return Promise.resolve(
        [...subscriptions.values()].filter(
          (s) => s.scope === 'repository' && s.repositoryId === repoId,
        ),
      )
    },
    listSubscriptionsForThread(threadKind, repoId, threadNumber) {
      return Promise.resolve(
        [...subscriptions.values()].filter(
          (s) =>
            s.scope === 'thread' &&
            s.repositoryId === repoId &&
            s.threadKind === threadKind &&
            s.threadNumber === threadNumber,
        ),
      )
    },
    saveSubscription(value) {
      subscriptions.set(value.key, value)
    },
    deleteSubscription(key) {
      subscriptions.delete(key)
    },

    getPreference(accountId) {
      return Promise.resolve(preferences.get(accountId))
    },
    savePreference(value) {
      preferences.set(value.accountId, value)
    },
  }
}

describe('Notifications oracle', () => {
  test('fans out issue/discussion activities with precedence, idempotency, access checks, and channel outbox', async () => {
    const store = memoryNotifications()
    const repoId = repositoryId(crypto.randomUUID())
    const actor = crypto.randomUUID()
    const assignee = crypto.randomUUID()
    const watcher = crypto.randomUUID()
    const ignoredUser = crypto.randomUUID()
    const revokedUser = crypto.randomUUID()
    const outboxEvents: Array<OutboxEvent> = []
    const outbox: OutboxWriter = {
      enqueue(event) {
        outboxEvents.push(event)
      },
    }

    const authorizedSet = new Set<string>([actor, assignee, watcher, ignoredUser])
    const accessFor =
      (uid: string): RepositoryAuthorization =>
      (kind, ownerId, name) => {
        if (!authorizedSet.has(uid)) return Promise.reject(Error('Denied'))
        return Promise.resolve({
          repositoryId: repoId,
          owner: kind + ':' + ownerId,
          name,
          abilities: { ...capabilities(['read']), createIssue: false },
          permission: 'read',
        })
      }

    const canReadRepository: RepositoryAssigneeEligibility = (_kind, _ownerId, _name, targetId) =>
      Promise.resolve(authorizedSet.has(targetId))

    const channels = new Map<string, AccountChannelInfo>([
      [
        assignee,
        {
          accountId: assignee,
          active: true,
          handle: 'alice',
          channels: [
            { provider: 'line', issuer: 'line-channel-1', subject: 'U-alice' },
            { provider: 'telegram', issuer: 'tg-bot-1', subject: '10001' },
          ],
        },
      ],
      [
        watcher,
        {
          accountId: watcher,
          active: true,
          handle: 'bob',
          channels: [{ provider: 'telegram', issuer: 'tg-bot-1', subject: '10002' }],
        },
      ],
    ])
    const lookupChannel: AccountChannelLookup = (uid) => Promise.resolve(channels.get(uid) ?? null)

    // Outsider cannot subscribe
    await expect(
      subscription(
        store,
        accessFor(revokedUser),
        revokedUser,
        {
          action: 'setRepository',
          kind: 'organization',
          ownerId: 'acme',
          name: 'ops',
          state: 'watching',
        },
        1000,
      ),
    ).rejects.toThrow('Denied')

    // Watcher subscribes to repository; ignoredUser ignores issue #1 explicitly
    await subscription(
      store,
      accessFor(watcher),
      watcher,
      {
        action: 'setRepository',
        kind: 'organization',
        ownerId: 'acme',
        name: 'ops',
        state: 'watching',
      },
      1000,
    )
    await subscription(
      store,
      accessFor(ignoredUser),
      ignoredUser,
      {
        action: 'setThread',
        kind: 'organization',
        ownerId: 'acme',
        name: 'ops',
        threadKind: 'issue',
        threadNumber: 1,
        state: 'ignored',
      },
      1001,
    )
    await subscription(
      store,
      accessFor(ignoredUser),
      ignoredUser,
      {
        action: 'setRepository',
        kind: 'organization',
        ownerId: 'acme',
        name: 'ops',
        state: 'ignored',
      },
      1001,
    )

    // Outsider cannot read repository watchers; authorized reader sees only active watchers
    await expect(
      subscription(
        store,
        accessFor(revokedUser),
        revokedUser,
        { action: 'watchers', kind: 'organization', ownerId: 'acme', name: 'ops' },
        1002,
      ),
    ).rejects.toThrow('Denied')

    const watchersResult = (await subscription(
      store,
      accessFor(actor),
      actor,
      { action: 'watchers', kind: 'organization', ownerId: 'acme', name: 'ops' },
      1002,
    )) as { count: number; items: Array<{ accountId: string }> }
    expect(watchersResult.count).toBe(1)
    expect(watchersResult.items.map((item) => item.accountId)).toEqual([watcher])

    // Assignee disables Telegram push, keeping LINE push enabled
    await notification(
      store,
      accessFor(assignee),
      assignee,
      {
        action: 'updatePreferences',
        preferences: { telegramEnabled: false, lineEnabled: true },
      },
      1002,
    )

    const issueEvent: IssueActivityEvent = {
      eventId: crypto.randomUUID(),
      type: 'issues.assigned',
      repositoryId: repoId,
      ownerKind: 'organization',
      ownerId: 'acme',
      ownerHandle: 'acme',
      repoName: 'ops',
      issueNumber: 1,
      title: '季度合規稽核',
      actor,
      assignees: [assignee],
      mentionedAccountIds: [ignoredUser, revokedUser],
      participantIds: [actor],
      summary: '將議題 #1 指派給您',
      occurredAt: Date.UTC(2026, 0, 15, 10, 0, 0),
    }

    const first = await handleActivity(
      {
        ...store,
        getSubscription() {
          throw Error('Subscriptions were already loaded for this repository and thread')
        },
      },
      { canReadRepository, lookupChannel, outbox },
      issueEvent,
      Date.UTC(2026, 0, 15, 10, 0, 0),
    )

    // Self-actor muted, ignoredUser suppressed despite mention, revokedUser rejected by access check
    expect(first.notified).toHaveLength(2)
    expect(first.notified).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ recipientId: assignee, reason: 'assign' }),
        expect.objectContaining({ recipientId: watcher, reason: 'watching' }),
      ]),
    )
    // Assignee receives LINE only (Telegram disabled); watcher receives Telegram
    expect(first.dispatched).toHaveLength(2)
    expect(outboxEvents).toHaveLength(2)
    expect(outboxEvents.map((e) => e.type).sort()).toEqual([
      'notifications.deliver.line',
      'notifications.deliver.telegram',
    ])

    // Replaying the exact same eventId is an idempotent no-op
    const replay = await handleActivity(
      store,
      { canReadRepository, lookupChannel, outbox },
      issueEvent,
      Date.UTC(2026, 0, 15, 10, 0, 5),
    )
    expect(replay.notified).toHaveLength(0)
    expect(replay.dispatched).toHaveLength(0)
    expect(outboxEvents).toHaveLength(2)

    // Discussion activity routes to watcher & mentioned recipient
    const discussionEvent: DiscussionActivityEvent = {
      eventId: crypto.randomUUID(),
      type: 'discussions.answered',
      repositoryId: repoId,
      ownerKind: 'organization',
      ownerId: 'acme',
      ownerHandle: 'acme',
      repoName: 'ops',
      discussionNumber: 7,
      title: '採購審核流程說明',
      actor,
      mentionedAccountIds: [assignee],
      participantIds: [actor],
      summary: '已標記最佳解答',
      occurredAt: Date.UTC(2026, 0, 15, 11, 0, 0),
    }
    const discResult = await handleActivity(
      store,
      { canReadRepository, lookupChannel, outbox },
      discussionEvent,
      Date.UTC(2026, 0, 15, 11, 0, 0),
    )
    expect(discResult.notified).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ recipientId: assignee, reason: 'mention' }),
        expect.objectContaining({ recipientId: watcher, reason: 'watching' }),
      ]),
    )

    // Revoking watcher's repository access hides private repository notifications on inbox read
    authorizedSet.delete(watcher)
    await expect(
      subscription(store, accessFor(watcher), watcher, { action: 'list' }, Date.now(), () =>
        Promise.resolve([]),
      ),
    ).resolves.toEqual({ items: [] })
    const watcherInbox = (await notification(
      store,
      accessFor(watcher),
      watcher,
      { action: 'list' },
      Date.UTC(2026, 0, 15, 12, 0, 0),
    )) as { unreadCount: number; items: Array<unknown> }
    expect(watcherInbox.unreadCount).toBe(0)
    expect(watcherInbox.items).toHaveLength(0)
  })

  test('enforces inbox state transitions, thread coalescing, quiet hours boundaries, and ownership isolation', async () => {
    const store = memoryNotifications()
    const repoId = repositoryId(crypto.randomUUID())
    const actor = crypto.randomUUID()
    const recipient = crypto.randomUUID()
    const otherUser = crypto.randomUUID()

    const access: RepositoryAuthorization = (kind, ownerId, name) =>
      Promise.resolve({
        repositoryId: repoId,
        owner: kind + ':' + ownerId,
        name,
        abilities: { ...capabilities(['read']), createIssue: false },
        permission: 'read',
      })

    // Invalid quiet hours are rejected
    await expect(
      notification(
        store,
        access,
        recipient,
        { action: 'updatePreferences', preferences: { quietHoursStart: 22, quietHoursEnd: null } },
        1000,
      ),
    ).rejects.toThrow('Quiet hours require both start and end')

    await expect(
      notification(
        store,
        access,
        recipient,
        { action: 'updatePreferences', preferences: { quietHoursStart: 9, quietHoursEnd: 9 } },
        1000,
      ),
    ).rejects.toThrow('Quiet hours start and end must differ')

    // Cross-account preference access denied
    await expect(
      notification(
        store,
        access,
        otherUser,
        { action: 'getPreferences', recipientId: recipient },
        1000,
      ),
    ).rejects.toThrow('Denied')

    // Set overnight quiet hours [22, 7) UTC
    const pref = (await notification(
      store,
      access,
      recipient,
      { action: 'updatePreferences', preferences: { quietHoursStart: 22, quietHoursEnd: 7 } },
      1000,
    )) as NotificationPreference

    // Exact boundary thresholds for overnight quiet hours
    expect(isInQuietHours(pref, Date.UTC(2026, 0, 15, 21, 59, 59))).toBe(false)
    expect(isInQuietHours(pref, Date.UTC(2026, 0, 15, 22, 0, 0))).toBe(true)
    expect(isInQuietHours(pref, Date.UTC(2026, 0, 16, 6, 59, 59))).toBe(true)
    expect(isInQuietHours(pref, Date.UTC(2026, 0, 16, 7, 0, 0))).toBe(false)

    // Activity during quiet hours saves web inbox notification but suppresses external push
    const quietResult = await handleActivity(
      store,
      {
        canReadRepository: () => Promise.resolve(true),
        lookupChannel: () =>
          Promise.resolve({
            accountId: recipient,
            active: true,
            handle: 'rec',
            channels: [{ provider: 'line', issuer: 'ch', subject: 'U-rec' }],
          }),
      },
      {
        eventId: crypto.randomUUID(),
        type: 'issues.commented',
        repositoryId: repoId,
        ownerKind: 'organization',
        ownerId: 'acme',
        ownerHandle: 'acme',
        repoName: 'ops',
        issueNumber: 3,
        title: '夜班異常回報',
        actor,
        assignees: [],
        mentionedAccountIds: [recipient],
        participantIds: [actor],
        summary: '新增留言',
        occurredAt: Date.UTC(2026, 0, 15, 23, 30, 0),
      },
      Date.UTC(2026, 0, 15, 23, 30, 0),
    )
    expect(quietResult.notified).toHaveLength(1)
    expect(quietResult.dispatched).toHaveLength(0)

    const notifId = quietResult.notified[0].notificationId

    // Other user cannot mark recipient's notification read
    await expect(
      notification(store, access, otherUser, { action: 'markRead', id: notifId }, 2000),
    ).rejects.toThrow('Not found')

    await expect(
      notification(store, access, otherUser, { action: 'save', id: notifId }, 2000),
    ).rejects.toThrow('Not found')
    await expect(
      notification(
        store,
        () => Promise.reject(Error('Denied')),
        recipient,
        { action: 'save', id: notifId },
        2000,
      ),
    ).rejects.toThrow('Denied')
    await notification(store, access, recipient, { action: 'save', id: notifId }, 2000)
    await expect(
      notification(store, access, recipient, { action: 'list', view: 'saved' }, 2000),
    ).resolves.toMatchObject({ items: [{ id: notifId, saved: true }] })
    await expect(
      notification(
        store,
        access,
        recipient,
        { action: 'list', view: 'saved', cursor: '0:' + notifId, limit: 1 },
        2000,
      ),
    ).resolves.toMatchObject({ items: [], hasMore: false })
    await expect(
      notification(store, access, recipient, { action: 'list', cursor: 'bad' }, 2000),
    ).rejects.toThrow('Invalid cursor')
    await expect(
      notification(
        store,
        access,
        recipient,
        { action: 'markDone', ids: [notifId, crypto.randomUUID()] },
        2000,
      ),
    ).rejects.toThrow('Not found')
    await expect(
      notification(store, access, recipient, { action: 'markDone', ids: [notifId, notifId] }, 2000),
    ).rejects.toThrow('Duplicate notification')
    await expect(
      notification(store, access, recipient, { action: 'list', view: 'saved' }, 2000),
    ).resolves.toMatchObject({ items: [{ id: notifId, done: false }] })
    await expect(
      notification(store, access, recipient, { action: 'unsave', ids: [notifId] }, 2000),
    ).resolves.toEqual({ updated: 1 })
    // Mark read -> unread -> done -> unread (rejected!)
    await notification(store, access, recipient, { action: 'markRead', id: notifId }, 2001)
    await notification(store, access, recipient, { action: 'markUnread', id: notifId }, 2002)
    await notification(store, access, recipient, { action: 'markDone', id: notifId }, 2003)

    await expect(
      notification(store, access, recipient, { action: 'markUnread', id: notifId }, 2004),
    ).rejects.toThrow('Cannot mark done notification as unread')

    await expect(
      notification(store, access, recipient, { action: 'list', view: 'saved' }, 2004),
    ).resolves.toMatchObject({ items: [] })
    await expect(
      notification(store, access, recipient, { action: 'list', view: 'done' }, 2004),
    ).resolves.toMatchObject({ items: [{ id: notifId, done: true }] })
    await expect(
      notification(store, access, recipient, { action: 'save', id: notifId }, 2004),
    ).rejects.toThrow('Cannot save completed notification')
    // New activity on the same thread coalesces & reopens the done notification with same ID
    const reopened = await handleActivity(
      store,
      {
        canReadRepository: () => Promise.resolve(true),
        lookupChannel: () => Promise.resolve(null),
      },
      {
        eventId: crypto.randomUUID(),
        type: 'issues.state-changed',
        repositoryId: repoId,
        ownerKind: 'organization',
        ownerId: 'acme',
        ownerHandle: 'acme',
        repoName: 'ops',
        issueNumber: 3,
        title: '夜班異常回報',
        actor,
        assignees: [],
        mentionedAccountIds: [],
        threadAuthor: recipient,
        participantIds: [actor, recipient],
        summary: '關閉了議題 #3',
        occurredAt: Date.UTC(2026, 0, 16, 9, 0, 0),
      },
      Date.UTC(2026, 0, 16, 9, 0, 0),
    )
    expect(reopened.notified[0].notificationId).toBe(notifId)
    expect(reopened.notified[0].reason).toBe('state_change')

    const count = (await notification(
      store,
      access,
      recipient,
      { action: 'unreadCount' },
      Date.UTC(2026, 0, 16, 9, 5, 0),
    )) as { unreadCount: number }
    expect(count.unreadCount).toBe(1)
    const now = Date.UTC(2026, 0, 16, 9, 5, 0)
    const focused = () =>
      notification(store, access, recipient, { action: 'list', view: 'focused' }, now)
    const visible = { items: [{ id: notifId, unread: true }] }
    await expect(focused()).resolves.toMatchObject(visible)
    const current = await store.byId(recipient, notifId)
    if (!current) throw Error('Missing thread')
    const key = notificationDocKey(recipient, 'issue', repoId, 3)
    expect(restoreNotification(key, current)).toMatchObject({
      authored: true,
      activityAt: current.activityAt,
    })
    for (const field of ['authored', 'activityAt']) {
      expect(() => restoreNotification(key, { ...current, [field]: undefined })).toThrow()
    }
    store.saveNotification({ ...current, authored: false, reason: 'author' })
    await expect(focused()).resolves.toMatchObject({ items: [] })
    const watch = setThreadSubscription(undefined, recipient, repoId, 'issue', 3, 'watching', now)
    store.saveSubscription(watch)
    await expect(focused()).resolves.toMatchObject(visible)
    await notification(
      store,
      access,
      recipient,
      { action: 'markRead', id: notifId, expectedEvent: 'previous' },
      now,
    )
    await expect(focused()).resolves.toMatchObject(visible)
    await notification(
      store,
      access,
      recipient,
      { action: 'markRead', id: notifId, expectedEvent: current.sourceEventId },
      now,
    )
    await expect(focused()).resolves.toMatchObject({ items: [{ id: notifId, unread: false }] })
    store.deleteSubscription(watch.key)
    await expect(focused()).resolves.toMatchObject({ items: [] })
  })

  test('rejects corrupted persisted snapshots instead of treating them as missing', () => {
    expect(() => restoreNotification('bad-key', { id: 'not-a-uuid' })).toThrow()
    expect(() => restoreSubscription('bad-key', { scope: 'repository' })).toThrow()
    expect(() =>
      restoreNotificationPreference(crypto.randomUUID(), {
        accountId: crypto.randomUUID(),
        webEnabled: true,
        lineEnabled: true,
        telegramEnabled: true,
        participatingOnly: false,
        muteSelf: true,
        quietHoursStart: null,
        quietHoursEnd: null,
        updatedAt: 1000,
      }),
    ).toThrow()
  })
})

test('repository watch preferences respect direct participation and thread overrides', async () => {
  const actor = crypto.randomUUID(),
    recipientId = crypto.randomUUID(),
    repo = repositoryId(crypto.randomUUID())
  const preference = defaultNotificationPreference(recipientId, 1)
  const base = {
    actor,
    recipientId,
    preference,
    activityKind: 'issues.commented',
    repositorySubscription: 'participating',
    threadSubscription: null,
    isAssignee: false,
    isParticipant: false,
    isMentioned: false,
  } as const
  expect(resolveNotificationReason(base)).toBeNull()
  expect(resolveNotificationReason({ ...base, isParticipant: true })).toBe('comment')
  expect(resolveNotificationReason({ ...base, isMentioned: true })).toBe('mention')
  const watch = { ...base, repositorySubscription: 'watching' } as const
  expect(resolveNotificationReason(watch)).toBe('watching')
  expect(
    resolveNotificationReason({ ...watch, preference: { ...preference, participatingOnly: true } }),
  ).toBeNull()
  expect(resolveNotificationReason({ ...watch, threadSubscription: 'ignored' })).toBeNull()
  const mute = { ...base, repositorySubscription: 'ignored' } as const
  expect(resolveNotificationReason({ ...mute, isMentioned: true })).toBeNull()
  expect(resolveNotificationReason({ ...mute, threadSubscription: 'watching' })).toBe('subscribed')
  const store = memoryNotifications()
  const access: RepositoryAuthorization = () =>
    Promise.resolve({
      repositoryId: repo,
      owner: 'dev',
      name: 'app',
      abilities: { ...capabilities(['read']), createIssue: false },
      permission: 'read',
    })
  const set = (state: string, now: number) =>
    subscription(
      store,
      access,
      recipientId,
      { action: 'setRepository', state, name: 'app', ownerId: 'dev' },
      now,
    )
  await set('participating', 10)
  await set('participating', 20)
  await expect(store.listSubscriptionsByAccount(recipientId)).resolves.toMatchObject([
    { state: 'participating', updatedAt: 10 },
  ])
  await expect(set('bad', 30)).rejects.toThrow('Invalid subscription state')
})
