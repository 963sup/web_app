import { repositoryId } from '../../../shared/kernel/repository-id'
import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type NotificationReason =
  | 'assign'
  | 'mention'
  | 'author'
  | 'comment'
  | 'state_change'
  | 'subscribed'
  | 'watching'

export type NotificationThreadKind = 'issue' | 'discussion'
export type NotificationOwnerKind = 'personal' | 'organization'

const reasons = new Set<NotificationReason>([
  'assign',
  'mention',
  'author',
  'comment',
  'state_change',
  'subscribed',
  'watching',
])

const threadKinds = new Set<NotificationThreadKind>(['issue', 'discussion'])
const ownerKinds = new Set<NotificationOwnerKind>(['personal', 'organization'])

export type Notification = Readonly<{
  id: string
  recipientId: string
  authored: boolean
  reason: NotificationReason
  threadKey: string
  threadKind: NotificationThreadKind
  repositoryId: RepositoryId
  ownerKind: NotificationOwnerKind
  ownerId: string
  ownerHandle: string
  repoName: string
  threadNumber: number
  title: string
  summary: string
  actor: string
  sourceEventId: string
  readAt: number | null
  saved?: boolean
  doneAt: number | null
  createdAt: number
  activityAt: number
  updatedAt: number
}>

export type NotificationActivityInput = Readonly<{
  id: string
  recipientId: string
  authored?: boolean
  reason: NotificationReason
  threadKind: NotificationThreadKind
  repositoryId: RepositoryId
  ownerKind: NotificationOwnerKind
  ownerId: string
  ownerHandle: string
  repoName: string
  threadNumber: number
  title: string
  summary: string
  actor: string
  sourceEventId: string
  occurredAt: number
}>

function cleanReason(value: unknown): NotificationReason {
  if (typeof value === 'string' && reasons.has(value as NotificationReason)) {
    return value as NotificationReason
  }
  throw Error('Invalid notification reason')
}

export function notificationThreadKind(value: unknown): NotificationThreadKind {
  if (typeof value === 'string' && threadKinds.has(value as NotificationThreadKind)) {
    return value as NotificationThreadKind
  }
  throw Error('Invalid thread kind')
}

function cleanOwnerKind(value: unknown): NotificationOwnerKind {
  if (typeof value === 'string' && ownerKinds.has(value as NotificationOwnerKind)) {
    return value as NotificationOwnerKind
  }
  throw Error('Invalid owner kind')
}

export function notificationThreadNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw Error('Invalid thread number')
  return parsed
}

function cleanLabel(value: unknown, label: string, maxLength: number): string {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed || trimmed.length > maxLength) throw Error('Invalid ' + label)
  return trimmed
}

function notificationThreadKey(
  threadKind: NotificationThreadKind,
  repoId: RepositoryId,
  threadNumber: number,
): string {
  return threadKind + ':' + repoId + ':' + notificationThreadNumber(threadNumber)
}

export function notificationDocKey(
  recipientId: string,
  threadKind: NotificationThreadKind,
  repoId: RepositoryId,
  threadNumber: number,
): string {
  return (
    uuidV4(recipientId) +
    '_' +
    notificationThreadKind(threadKind) +
    '_' +
    repoId +
    '_' +
    notificationThreadNumber(threadNumber)
  )
}

function createNotification(input: NotificationActivityInput): Notification {
  const kind = notificationThreadKind(input.threadKind)
  const num = notificationThreadNumber(input.threadNumber)
  const repoId = repositoryId(input.repositoryId)
  const occurred = timestamp(input.occurredAt)
  return {
    id: uuidV4(input.id),
    recipientId: uuidV4(input.recipientId),
    reason: cleanReason(input.reason),
    authored: input.authored === true,
    activityAt: occurred,
    threadKey: notificationThreadKey(kind, repoId, num),
    threadKind: kind,
    repositoryId: repoId,
    ownerKind: cleanOwnerKind(input.ownerKind),
    ownerId: cleanLabel(input.ownerId, 'owner ID', 120),
    ownerHandle: cleanLabel(input.ownerHandle, 'owner handle', 120),
    repoName: cleanLabel(input.repoName, 'repository name', 100),
    threadNumber: num,
    title: cleanLabel(input.title, 'notification title', 200),
    summary: cleanLabel(input.summary, 'notification summary', 500),
    actor: uuidV4(input.actor),
    sourceEventId: cleanLabel(input.sourceEventId, 'source event ID', 160),
    readAt: null,
    doneAt: null,
    createdAt: occurred,
    updatedAt: occurred,
  }
}

export function upsertNotificationFromActivity(
  existing: Notification | undefined,
  input: NotificationActivityInput,
): { notification: Notification; changed: boolean } {
  const fresh = createNotification(input)
  if (!existing) return { notification: fresh, changed: true }
  if (existing.sourceEventId === fresh.sourceEventId) {
    return { notification: existing, changed: false }
  }
  const updatedAt = Math.max(existing.updatedAt, fresh.updatedAt)
  return {
    notification: {
      ...fresh,
      id: existing.id,
      saved: existing.saved ?? false,
      createdAt: existing.createdAt,
      updatedAt,
      readAt: null,
      doneAt: null,
    },
    changed: true,
  }
}

export function markNotificationRead(notification: Notification, now: number): Notification {
  const at = timestamp(now)
  if (notification.readAt !== null) return notification
  return {
    ...notification,
    readAt: at,
    updatedAt: Math.max(notification.updatedAt, at),
  }
}

export function markNotificationUnread(notification: Notification, now: number): Notification {
  const at = timestamp(now)
  if (notification.doneAt !== null) throw Error('Cannot mark done notification as unread')
  if (notification.readAt === null) return notification
  return {
    ...notification,
    readAt: null,
    updatedAt: Math.max(notification.updatedAt, at),
  }
}

export function markNotificationDone(notification: Notification, now: number): Notification {
  const at = timestamp(now)
  if (notification.doneAt !== null) return notification
  return {
    ...notification,
    readAt: notification.readAt ?? at,
    doneAt: at,
    saved: false,
    updatedAt: Math.max(notification.updatedAt, at),
  }
}

export function setSaved(item: Notification, saved: boolean): Notification {
  if (item.doneAt !== null) throw Error('Cannot save completed notification')
  return { ...item, saved }
}
export function restoreNotification(key: string, row: Record<string, unknown>): Notification {
  const {
    id,
    recipientId,
    reason,
    threadKey,
    threadKind,
    repositoryId: repo,
    ownerKind,
    ownerId,
    ownerHandle,
    repoName,
    threadNumber,
    title,
    summary,
    actor,
    sourceEventId,
    readAt,
    doneAt,
    createdAt,
    updatedAt,
  } = row
  invariant(
    typeof id === 'string' &&
      typeof recipientId === 'string' &&
      typeof reason === 'string' &&
      typeof threadKey === 'string' &&
      typeof threadKind === 'string' &&
      typeof repo === 'string' &&
      typeof ownerKind === 'string' &&
      typeof ownerId === 'string' &&
      typeof ownerHandle === 'string' &&
      typeof repoName === 'string' &&
      typeof threadNumber === 'number' &&
      typeof title === 'string' &&
      typeof summary === 'string' &&
      typeof actor === 'string' &&
      typeof sourceEventId === 'string' &&
      (readAt === null || typeof readAt === 'number') &&
      (doneAt === null || typeof doneAt === 'number') &&
      typeof createdAt === 'number' &&
      typeof updatedAt === 'number',
  )
  const repoId = repositoryId(repo)
  const kind = notificationThreadKind(threadKind)
  const num = notificationThreadNumber(threadNumber)
  const expectedKey = notificationDocKey(recipientId, kind, repoId, num)
  invariant(key === expectedKey)
  invariant(threadKey === notificationThreadKey(kind, repoId, num))
  const parsedReadAt = readAt === null ? null : timestamp(readAt)
  invariant(typeof row.authored === 'boolean')
  invariant(typeof row.activityAt === 'number')
  invariant(row.saved === undefined || typeof row.saved === 'boolean')
  const parsedDoneAt = doneAt === null ? null : timestamp(doneAt)
  if (parsedDoneAt !== null) invariant(parsedReadAt !== null)
  return {
    id: uuidV4(id),
    recipientId: uuidV4(recipientId),
    reason: cleanReason(reason),
    authored: row.authored === true,
    activityAt: timestamp(row.activityAt),
    threadKey,
    threadKind: kind,
    repositoryId: repoId,
    ownerKind: cleanOwnerKind(ownerKind),
    ownerId: cleanLabel(ownerId, 'owner ID', 120),
    ownerHandle: cleanLabel(ownerHandle, 'owner handle', 120),
    repoName: cleanLabel(repoName, 'repository name', 100),
    threadNumber: num,
    title: cleanLabel(title, 'notification title', 200),
    summary: cleanLabel(summary, 'notification summary', 500),
    actor: uuidV4(actor),
    sourceEventId: cleanLabel(sourceEventId, 'source event ID', 160),
    readAt: parsedReadAt,
    doneAt: parsedDoneAt,
    saved: row.saved === true,
    createdAt: timestamp(createdAt),
    updatedAt: timestamp(updatedAt),
  }
}
