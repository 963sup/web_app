import type { Notification, NotificationReason } from './notifications-notification.aggregates'
import type { NotificationPreference } from './notifications-notification-preference.aggregates'
import type { SubscriptionState } from './notifications-subscription.aggregates'

export type DeliveryChannelProvider = 'line' | 'telegram'

export type ChannelBindingRef = Readonly<{
  provider: DeliveryChannelProvider
  issuer: string
  subject: string
}>

export type ChannelDeliveryTask = Readonly<{
  provider: DeliveryChannelProvider
  issuer: string
  subject: string
  recipientId: string
  notificationId: string
  reason: NotificationReason
  text: string
  deepLinkPath: string
  dedupeKey: string
}>

export type RecipientRoutingInput = Readonly<{
  recipientId: string
  actor: string
  activityKind:
    | 'issues.created'
    | 'issues.assigned'
    | 'issues.commented'
    | 'issues.state-changed'
    | 'issues.relation-changed'
    | 'discussions.created'
    | 'discussions.commented'
    | 'discussions.answered'
  isAssignee: boolean
  isMentioned: boolean
  isParticipant: boolean
  threadSubscription: SubscriptionState | null
  repositorySubscription: SubscriptionState | null
  preference: NotificationPreference
}>

export const maxInboxPageLimit = 100
export const defaultInboxPageLimit = 25
const maxChannelMessageLength = 500

export function canNotification(actorId: string, recipientId: string): boolean {
  return Boolean(actorId) && actorId === recipientId
}

export function resolveNotificationReason(input: RecipientRoutingInput): NotificationReason | null {
  if (input.preference.muteSelf && input.recipientId === input.actor) return null
  if (input.threadSubscription === 'ignored') return null
  if (input.repositorySubscription === 'ignored' && input.threadSubscription !== 'watching') {
    return null
  }

  if (
    input.isAssignee &&
    (input.activityKind === 'issues.assigned' || input.activityKind === 'issues.created')
  ) {
    return 'assign'
  }
  if (input.isMentioned) return 'mention'
  if (input.isParticipant) {
    if (input.activityKind === 'issues.state-changed') return 'state_change'
    if (
      input.activityKind === 'issues.commented' ||
      input.activityKind === 'discussions.commented' ||
      input.activityKind === 'discussions.answered'
    ) {
      return 'comment'
    }
    return 'author'
  }
  if (input.threadSubscription === 'watching') return 'subscribed'
  if (input.repositorySubscription === 'watching' && !input.preference.participatingOnly) {
    return 'watching'
  }
  return null
}

export function isInQuietHours(preference: NotificationPreference, nowMs: number): boolean {
  if (preference.quietHoursStart === null || preference.quietHoursEnd === null) return false
  const hour = new Date(nowMs).getUTCHours()
  const start = preference.quietHoursStart
  const end = preference.quietHoursEnd
  if (start < end) return hour >= start && hour < end
  return hour >= start || hour < end
}

export function selectDeliveryChannels(
  preference: NotificationPreference,
  channels: ReadonlyArray<ChannelBindingRef>,
  nowMs: number,
): Array<ChannelBindingRef> {
  if (isInQuietHours(preference, nowMs)) return []
  return channels.filter((channel) => {
    if (channel.provider === 'line') return preference.lineEnabled
    return preference.telegramEnabled
  })
}

export function notificationDeepLinkPath(notification: Notification): string {
  const segment = notification.threadKind === 'issue' ? 'issues' : 'discussions'
  return (
    '/' +
    notification.ownerHandle +
    '/' +
    notification.repoName +
    '/' +
    segment +
    '/' +
    notification.threadNumber
  )
}

export function formatChannelDispatchText(notification: Notification): string {
  const prefix =
    '[' +
    notification.ownerHandle +
    '/' +
    notification.repoName +
    ' #' +
    notification.threadNumber +
    '] '
  const raw = prefix + notification.title + '\n' + notification.summary
  if (raw.length <= maxChannelMessageLength) return raw
  return raw.slice(0, maxChannelMessageLength - 1) + '…'
}

export function buildChannelDeliveryTasks(
  notification: Notification,
  preference: NotificationPreference,
  channels: ReadonlyArray<ChannelBindingRef>,
  nowMs: number,
): Array<ChannelDeliveryTask> {
  const activeChannels = selectDeliveryChannels(preference, channels, nowMs)
  if (!activeChannels.length) return []
  const deepLinkPath = notificationDeepLinkPath(notification)
  const text = formatChannelDispatchText(notification)
  return activeChannels.map((channel) => ({
    provider: channel.provider,
    issuer: channel.issuer,
    subject: channel.subject,
    recipientId: notification.recipientId,
    notificationId: notification.id,
    reason: notification.reason,
    text,
    deepLinkPath,
    dedupeKey:
      notification.sourceEventId +
      ':' +
      notification.recipientId +
      ':' +
      channel.provider +
      ':' +
      channel.subject,
  }))
}
