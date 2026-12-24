import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'

export type NotificationPreference = Readonly<{
  accountId: string
  webEnabled: boolean
  lineEnabled: boolean
  telegramEnabled: boolean
  participatingOnly: boolean
  muteSelf: boolean
  quietHoursStart: number | null
  quietHoursEnd: number | null
  updatedAt: number
}>

export type NotificationPreferencePatch = Readonly<{
  webEnabled?: boolean
  lineEnabled?: boolean
  telegramEnabled?: boolean
  participatingOnly?: boolean
  muteSelf?: boolean
  quietHoursStart?: number | null
  quietHoursEnd?: number | null
}>

function cleanHour(value: unknown, label: string): number | null {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 23) {
    throw Error('Invalid ' + label)
  }
  return value
}

function validateQuietHours(start: number | null, end: number | null) {
  if ((start === null) !== (end === null)) {
    throw Error('Quiet hours require both start and end')
  }
  if (start !== null && end !== null && start === end) {
    throw Error('Quiet hours start and end must differ')
  }
}

export function defaultNotificationPreference(
  accountId: string,
  now: number,
): NotificationPreference {
  return {
    accountId: uuidV4(accountId),
    webEnabled: true,
    lineEnabled: true,
    telegramEnabled: true,
    participatingOnly: false,
    muteSelf: true,
    quietHoursStart: null,
    quietHoursEnd: null,
    updatedAt: timestamp(now),
  }
}

export function updateNotificationPreference(
  current: NotificationPreference,
  patch: NotificationPreferencePatch,
  now: number,
): NotificationPreference {
  const nextStart =
    patch.quietHoursStart !== undefined
      ? cleanHour(patch.quietHoursStart, 'quiet hours start')
      : current.quietHoursStart
  const nextEnd =
    patch.quietHoursEnd !== undefined
      ? cleanHour(patch.quietHoursEnd, 'quiet hours end')
      : current.quietHoursEnd
  validateQuietHours(nextStart, nextEnd)

  const boolField = (next: unknown, fallback: boolean, label: string) => {
    if (next === undefined) return fallback
    if (typeof next !== 'boolean') throw Error('Invalid ' + label)
    return next
  }

  return {
    accountId: current.accountId,
    webEnabled: boolField(patch.webEnabled, current.webEnabled, 'webEnabled'),
    lineEnabled: boolField(patch.lineEnabled, current.lineEnabled, 'lineEnabled'),
    telegramEnabled: boolField(patch.telegramEnabled, current.telegramEnabled, 'telegramEnabled'),
    participatingOnly: boolField(
      patch.participatingOnly,
      current.participatingOnly,
      'participatingOnly',
    ),
    muteSelf: boolField(patch.muteSelf, current.muteSelf, 'muteSelf'),
    quietHoursStart: nextStart,
    quietHoursEnd: nextEnd,
    updatedAt: timestamp(now),
  }
}

export function restoreNotificationPreference(
  key: string,
  row: Record<string, unknown>,
): NotificationPreference {
  const {
    accountId,
    webEnabled,
    lineEnabled,
    telegramEnabled,
    participatingOnly,
    muteSelf,
    quietHoursStart,
    quietHoursEnd,
    updatedAt,
  } = row
  invariant(
    typeof accountId === 'string' &&
      accountId === key &&
      typeof webEnabled === 'boolean' &&
      typeof lineEnabled === 'boolean' &&
      typeof telegramEnabled === 'boolean' &&
      typeof participatingOnly === 'boolean' &&
      typeof muteSelf === 'boolean' &&
      (quietHoursStart === null || typeof quietHoursStart === 'number') &&
      (quietHoursEnd === null || typeof quietHoursEnd === 'number') &&
      typeof updatedAt === 'number',
  )
  const start = cleanHour(quietHoursStart, 'quiet hours start')
  const end = cleanHour(quietHoursEnd, 'quiet hours end')
  validateQuietHours(start, end)
  return {
    accountId: uuidV4(accountId),
    webEnabled,
    lineEnabled,
    telegramEnabled,
    participatingOnly,
    muteSelf,
    quietHoursStart: start,
    quietHoursEnd: end,
    updatedAt: timestamp(updatedAt),
  }
}
