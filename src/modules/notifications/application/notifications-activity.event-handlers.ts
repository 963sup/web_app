import type { RepositoryAssigneeEligibility } from '../../authorization/contracts'
import type { DiscussionActivityEvent } from '../../discussions/contracts'
import type { AccountChannelLookup } from '../../identity/contracts'
import type { IssueActivityEvent } from '../../issues/contracts'
import { enqueueDeliveryTask } from './notifications-delivery.services'
import type { OutboxWriter } from '../../../platform/execution/outbox.contract'
import { isUuidV4, timestamp } from '../../../shared/primitives/values'
import { upsertNotificationFromActivity } from '../domain/notifications-notification.aggregates'
import type {
  Notification,
  NotificationReason,
} from '../domain/notifications-notification.aggregates'
import { defaultNotificationPreference } from '../domain/notifications-notification-preference.aggregates'
import {
  buildChannelDeliveryTasks,
  resolveNotificationReason,
} from '../domain/notifications-notification.policies'
import type { ChannelDeliveryTask } from '../domain/notifications-notification.policies'
import type { NotificationStore } from '../domain/notifications-notification.repositories'

type ActivityHandlerDeps = Readonly<{
  canReadRepository: RepositoryAssigneeEligibility
  lookupChannel: AccountChannelLookup
  outbox?: OutboxWriter
}>

export async function handleActivity(
  store: NotificationStore,
  deps: ActivityHandlerDeps,
  activity: IssueActivityEvent | DiscussionActivityEvent,
  now: number,
) {
  const issue = 'issueNumber' in activity
  const threadKind = issue ? 'issue' : 'discussion'
  const threadNumber = issue ? activity.issueNumber : activity.discussionNumber
  const assignees = new Set(issue ? activity.assignees : [])
  const mentions = new Set(activity.mentionedAccountIds)
  const participants = new Set(activity.participantIds)
  const at = timestamp(now)
  const [repoSubs, threadSubs] = await Promise.all([
    store.listSubscriptionsForRepository(activity.repositoryId),
    store.listSubscriptionsForThread(threadKind, activity.repositoryId, threadNumber),
  ])

  const repoSubMap = new Map(repoSubs.map((sub) => [sub.accountId, sub.state]))
  const threadSubMap = new Map(threadSubs.map((sub) => [sub.accountId, sub.state]))

  const candidates = new Set<string>([
    ...assignees,
    ...mentions,
    ...participants,
    ...repoSubMap.keys(),
    ...threadSubMap.keys(),
  ])

  const pendingNotifications: Array<Notification> = []
  const notified: Array<
    Readonly<{ recipientId: string; notificationId: string; reason: NotificationReason }>
  > = []
  const dispatched: Array<ChannelDeliveryTask> = []
  let skipped = 0

  // Phase 1: execute all reads before any transaction writes (Firestore invariant)
  for (const recipientId of candidates) {
    if (!isUuidV4(recipientId)) {
      skipped += 1
      continue
    }

    const preference =
      (await store.getPreference(recipientId)) ?? defaultNotificationPreference(recipientId, at)
    const threadSubscription = threadSubMap.get(recipientId) ?? null
    const repositorySubscription = repoSubMap.get(recipientId) ?? null
    const reason = resolveNotificationReason({
      recipientId,
      actor: activity.actor,
      activityKind: activity.type,
      isAssignee: assignees.has(recipientId),
      isMentioned: mentions.has(recipientId),
      isParticipant: participants.has(recipientId),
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
      threadKind,
      activity.repositoryId,
      threadNumber,
    )

    const { notification: next, changed } = upsertNotificationFromActivity(existing, {
      id: existing?.id ?? crypto.randomUUID(),
      authored: activity.threadAuthor === recipientId,
      recipientId,
      reason,
      threadKind,
      repositoryId: activity.repositoryId,
      ownerKind: activity.ownerKind,
      ownerId: activity.ownerId,
      ownerHandle: activity.ownerHandle,
      repoName: activity.repoName,
      threadNumber,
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
        dispatched.push(...buildChannelDeliveryTasks(next, preference, channelInfo.channels, at))
      }
    }
  }

  // Phase 2: commit all writes atomically
  for (const next of pendingNotifications) {
    store.saveNotification(next)
  }
  if (deps.outbox) {
    for (const task of dispatched) {
      enqueueDeliveryTask(deps.outbox, task, at)
    }
  }

  return { notified, dispatched, skipped }
}
