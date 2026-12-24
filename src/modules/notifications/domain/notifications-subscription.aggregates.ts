import { repositoryId } from '../../../shared/kernel/repository-id'
import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import type { RepositoryId } from '../../../shared/kernel/repository-id'
import {
  notificationThreadKind,
  notificationThreadNumber,
} from './notifications-notification.aggregates'
import type { NotificationThreadKind } from './notifications-notification.aggregates'

export type SubscriptionScope = 'repository' | 'thread'
export type SubscriptionState = 'watching' | 'participating' | 'ignored'

const scopes = new Set<SubscriptionScope>(['repository', 'thread'])
const states = new Set<SubscriptionState>(['watching', 'participating', 'ignored'])

export type ThreadSubscription = Readonly<{
  key: string
  accountId: string
  scope: SubscriptionScope
  repositoryId: RepositoryId
  threadKind: NotificationThreadKind | null
  threadNumber: number | null
  state: SubscriptionState
  createdAt: number
  updatedAt: number
}>

export function subscriptionState(value: unknown): SubscriptionState {
  if (typeof value === 'string' && states.has(value as SubscriptionState)) {
    return value as SubscriptionState
  }
  throw Error('Invalid subscription state')
}

export function repositorySubscriptionKey(accountId: string, repoId: RepositoryId): string {
  return uuidV4(accountId) + '_repo_' + repositoryId(repoId)
}

export function threadSubscriptionKey(
  accountId: string,
  threadKind: NotificationThreadKind,
  repoId: RepositoryId,
  threadNumber: number,
): string {
  return (
    uuidV4(accountId) +
    '_' +
    notificationThreadKind(threadKind) +
    '_' +
    repositoryId(repoId) +
    '_' +
    notificationThreadNumber(threadNumber)
  )
}

export function setRepositorySubscription(
  existing: ThreadSubscription | undefined,
  accountId: string,
  repoId: RepositoryId,
  state: unknown,
  now: number,
): ThreadSubscription {
  const uid = uuidV4(accountId)
  const targetRepo = repositoryId(repoId)
  const at = timestamp(now)
  return {
    key: repositorySubscriptionKey(uid, targetRepo),
    accountId: uid,
    scope: 'repository',
    repositoryId: targetRepo,
    threadKind: null,
    threadNumber: null,
    state: subscriptionState(state),
    createdAt: existing?.createdAt ?? at,
    updatedAt: at,
  }
}

export function setThreadSubscription(
  existing: ThreadSubscription | undefined,
  accountId: string,
  repoId: RepositoryId,
  threadKind: unknown,
  threadNumber: unknown,
  state: unknown,
  now: number,
): ThreadSubscription {
  const uid = uuidV4(accountId)
  const targetRepo = repositoryId(repoId)
  const kind = notificationThreadKind(threadKind)
  const num = notificationThreadNumber(threadNumber)
  const at = timestamp(now)
  return {
    key: threadSubscriptionKey(uid, kind, targetRepo, num),
    accountId: uid,
    scope: 'thread',
    repositoryId: targetRepo,
    threadKind: kind,
    threadNumber: num,
    state: subscriptionState(state),
    createdAt: existing?.createdAt ?? at,
    updatedAt: at,
  }
}

export function restoreSubscription(key: string, row: Record<string, unknown>): ThreadSubscription {
  const {
    key: storedKey,
    accountId,
    scope,
    repositoryId: repo,
    threadKind,
    threadNumber,
    state,
    createdAt,
    updatedAt,
  } = row
  invariant(
    typeof storedKey === 'string' &&
      storedKey === key &&
      typeof accountId === 'string' &&
      typeof scope === 'string' &&
      scopes.has(scope as SubscriptionScope) &&
      typeof repo === 'string' &&
      typeof state === 'string' &&
      typeof createdAt === 'number' &&
      typeof updatedAt === 'number',
  )
  const uid = uuidV4(accountId)
  const repoId = repositoryId(repo)
  const nextState = subscriptionState(state)
  const created = timestamp(createdAt)
  const updated = timestamp(updatedAt)

  if (scope === 'repository') {
    invariant(threadKind === null && threadNumber === null)
    invariant(key === repositorySubscriptionKey(uid, repoId))
    return {
      key,
      accountId: uid,
      scope: 'repository',
      repositoryId: repoId,
      threadKind: null,
      threadNumber: null,
      state: nextState,
      createdAt: created,
      updatedAt: updated,
    }
  }

  invariant(typeof threadKind === 'string' && typeof threadNumber === 'number')
  const kind = notificationThreadKind(threadKind)
  const num = notificationThreadNumber(threadNumber)
  invariant(key === threadSubscriptionKey(uid, kind, repoId, num))
  return {
    key,
    accountId: uid,
    scope: 'thread',
    repositoryId: repoId,
    threadKind: kind,
    threadNumber: num,
    state: nextState,
    createdAt: created,
    updatedAt: updated,
  }
}
