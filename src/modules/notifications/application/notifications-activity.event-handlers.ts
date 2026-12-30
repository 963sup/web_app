import type { RepositoryAssigneeEligibility } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { DiscussionActivityEvent } from '../../discussions/domain/discussions-discussion-activity.events'
import type { AccountChannelLookup } from '../../identity/ports/identity-channel-binding.ports'
import type { IssueActivityEvent } from '../../issues/domain/issues-issue-activity.events'
import type { OutboxEvent, OutboxWriter } from '../../../platform/execution/outbox.contract'
import type { RepositoryId } from '../../../shared/kernel/repository-id'
import { timestamp, uuidV4 } from '../../../shared/primitives/values'
import { upsertNotificationFromActivity } from '../domain/notifications-notification.aggregates'
import type {
  Notification,
  NotificationOwnerKind,
  NotificationReason,
  NotificationThreadKind,
} from '../domain/notifications-notification.aggregates'
import { defaultNotificationPreference } from '../domain/notifications-notification-preference.aggregates'
import {
  buildChannelDeliveryTasks,
  resolveNotificationReason,
} from '../domain/notifications-notification.policies'
import type {
  ChannelBindingRef,
  ChannelDeliveryTask,
  RecipientRoutingInput,
} from '../domain/notifications-notification.policies'
import type { NotificationStore } from '../domain/notifications-notification.repositories'
import {
  repositorySubscriptionKey,
  threadSubscriptionKey,
} from '../domain/notifications-subscription.aggregates'

export type ActivityHandlerDeps = Readonly<{
  canReadRepository: RepositoryAssigneeEligibility
  lookupChannel: AccountChannelLookup
  outbox?: OutboxWriter
}>

export type ActivityDispatchResult = Readonly<{
  notified: Array<
    Readonly<{
      recipientId: string
      notificationId: string
      reason: NotificationReason
    }>
  >
  dispatched: Array<ChannelDeliveryTask>
  skipped: number
}>

type NormalizedActivity = Readonly<{
  eventId: string
  activityKind: RecipientRoutingInput['activityKind']
  threadKind: NotificationThreadKind
  repositoryId: RepositoryId
  ownerKind: NotificationOwnerKind
  ownerId: string
  ownerHandle: string
  repoName: string
  threadNumber: number
  title: string
  actor: string
  assignees: ReadonlySet<string>
  mentionedAccountIds: ReadonlySet<string>
  threadAuthor?: string
  participantIds: ReadonlySet<string>
  summary: string
  occurredAt: number
}>

function safeOutboxId(dedupeKey: string): string {
  return dedupeKey.replaceAll('/', '_').replaceAll('\0', '').slice(0, 160)
}

function isValidUuid(value: string): boolean {
  try {
    uuidV4(value)
    return true
  } catch {
    return false
  }
}

function enqueueDeliveryTask(outbox: OutboxWriter, task: ChannelDeliveryTask, now: number) {
  const event: OutboxEvent = Object.freeze({
    id: safeOutboxId(task.dedupeKey),
    type: 'notifications.deliver.' + task.provider,
    aggregateId: task.notificationId,
    payload: JSON.stringify({
      provider: task.provider,
      issuer: task.issuer,
      subject: task.subject,
      recipientId: task.recipientId,
      notificationId: task.notificationId,
      reason: task.reason,
      text: task.text,
      deepLinkPath: task.deepLinkPath,
    }),
    status: 'pending',
    attempts: 0,
    createdAtMs: now,
    availableAtMs: now,
    deliveredAtMs: null,
    lastError: null,
  })
  outbox.enqueue(event)
}

async function processNormalizedActivity(
  store: NotificationStore,
  deps: ActivityHandlerDeps,
  activity: NormalizedActivity,
  now: number,
): Promise<ActivityDispatchResult> {
  const at = timestamp(now)
  const [repoSubs, threadSubs] = await Promise.all([
    store.listSubscriptionsForRepository(activity.repositoryId),
    store.listSubscriptionsForThread(
      activity.threadKind,
      activity.repositoryId,
      activity.threadNumber,
    ),
  ])

  const repoSubMap = new Map(repoSubs.map((sub) => [sub.accountId, sub.state]))
  const threadSubMap = new Map(threadSubs.map((sub) => [sub.accountId, sub.state]))

  const candidates = new Set<string>([
    ...activity.assignees,
    ...activity.mentionedAccountIds,
    ...activity.participantIds,
    ...repoSubMap.keys(),
    ...threadSubMap.keys(),
  ])

  const pendingNotifications: Array<Notification> = []
  const pendingTasks: Array<ChannelDeliveryTask> = []
  const notified: Array<
    Readonly<{ recipientId: string; notificationId: string; reason: NotificationReason }>
  > = []
  const dispatched: Array<ChannelDeliveryTask> = []
  let skipped = 0

  // Phase 1: execute all reads before any transaction writes (Firestore invariant)
  for (const recipientId of candidates) {
    if (!isValidUuid(recipientId)) {
      skipped += 1
      continue
    }

    const [storedPreference, directThreadSub, directRepoSub] = await Promise.all([
      store.getPreference(recipientId),
      threadSubMap.has(recipientId)
        ? Promise.resolve(undefined)
        : store.getSubscription(
            threadSubscriptionKey(
              recipientId,
              activity.threadKind,
              activity.repositoryId,
              activity.threadNumber,
            ),
          ),
      repoSubMap.has(recipientId)
        ? Promise.resolve(undefined)
        : store.getSubscription(repositorySubscriptionKey(recipientId, activity.repositoryId)),
    ])

    const preference = storedPreference ?? defaultNotificationPreference(recipientId, at)
    const threadSubscription = threadSubMap.get(recipientId) ?? directThreadSub?.state ?? null
    const repositorySubscription = repoSubMap.get(recipientId) ?? directRepoSub?.state ?? null

    const reason = resolveNotificationReason({
      recipientId,
      actor: activity.actor,
      activityKind: activity.activityKind,
      isAssignee: activity.assignees.has(recipientId),
      isMentioned: activity.mentionedAccountIds.has(recipientId),
      isParticipant: activity.participantIds.has(recipientId),
      threadSubscription,
      repositorySubscription,
      preference,
    })

    if (!reason) {
      skipped += 1
      continue
    }

    const authorized = await deps.canReadRepository(
      activity.ownerKind,
      activity.ownerId,
      activity.repoName,
      recipientId,
    )
    if (!authorized) {
      skipped += 1
      continue
    }

    const existing = await store.byThread(
      recipientId,
      activity.threadKind,
      activity.repositoryId,
      activity.threadNumber,
    )

    const { notification: next, changed } = upsertNotificationFromActivity(existing, {
      id: existing?.id ?? crypto.randomUUID(),
      authored: activity.threadAuthor === recipientId,
      recipientId,
      reason,
      threadKind: activity.threadKind,
      repositoryId: activity.repositoryId,
      ownerKind: activity.ownerKind,
      ownerId: activity.ownerId,
      ownerHandle: activity.ownerHandle,
      repoName: activity.repoName,
      threadNumber: activity.threadNumber,
      title: activity.title,
      summary: activity.summary,
      actor: activity.actor,
      sourceEventId: activity.eventId,
      occurredAt: activity.occurredAt,
    })

    if (!changed) {
      skipped += 1
      continue
    }

    if (preference.webEnabled) {
      pendingNotifications.push(next)
      notified.push({ recipientId, notificationId: next.id, reason: next.reason })
    }

    if (preference.lineEnabled || preference.telegramEnabled) {
      const channelInfo = await deps.lookupChannel(recipientId)
      if (channelInfo?.active && channelInfo.channels.length) {
        const translatedChannels: Array<ChannelBindingRef> = channelInfo.channels.map((ch) => ({
          provider: ch.provider,
          issuer: ch.issuer,
          subject: ch.subject,
        }))
        const tasks = buildChannelDeliveryTasks(next, preference, translatedChannels, at)
        for (const task of tasks) {
          pendingTasks.push(task)
          dispatched.push(task)
        }
      }
    }
  }

  // Phase 2: commit all writes atomically
  for (const next of pendingNotifications) {
    store.saveNotification(next)
  }
  if (deps.outbox) {
    for (const task of pendingTasks) {
      enqueueDeliveryTask(deps.outbox, task, at)
    }
  }

  return { notified, dispatched, skipped }
}

export async function handleIssueActivity(
  store: NotificationStore,
  deps: ActivityHandlerDeps,
  event: IssueActivityEvent,
  now: number,
): Promise<ActivityDispatchResult> {
  return processNormalizedActivity(
    store,
    deps,
    {
      eventId: event.eventId,
      activityKind: event.type,
      threadKind: 'issue',
      repositoryId: event.repositoryId,
      ownerKind: event.ownerKind,
      ownerId: event.ownerId,
      ownerHandle: event.ownerHandle,
      repoName: event.repoName,
      threadNumber: event.issueNumber,
      title: event.title,
      actor: event.actor,
      assignees: new Set(event.assignees),
      mentionedAccountIds: new Set(event.mentionedAccountIds),
      threadAuthor: event.threadAuthor,
      participantIds: new Set(event.participantIds),
      summary: event.summary,
      occurredAt: event.occurredAt,
    },
    now,
  )
}

export async function handleDiscussionActivity(
  store: NotificationStore,
  deps: ActivityHandlerDeps,
  event: DiscussionActivityEvent,
  now: number,
): Promise<ActivityDispatchResult> {
  return processNormalizedActivity(
    store,
    deps,
    {
      eventId: event.eventId,
      activityKind: event.type,
      threadKind: 'discussion',
      repositoryId: event.repositoryId,
      ownerKind: event.ownerKind,
      ownerId: event.ownerId,
      ownerHandle: event.ownerHandle,
      repoName: event.repoName,
      threadNumber: event.discussionNumber,
      title: event.title,
      actor: event.actor,
      assignees: new Set(),
      mentionedAccountIds: new Set(event.mentionedAccountIds),
      threadAuthor: event.threadAuthor,
      participantIds: new Set(event.participantIds),
      summary: event.summary,
      occurredAt: event.occurredAt,
    },
    now,
  )
}
