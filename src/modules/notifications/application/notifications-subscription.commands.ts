import type {
  AccessibleRepositories,
  AnyRepositoryAccess,
} from '../../collaboration/ports/collaboration-repository-access.ports'
import { uuidV4 } from '../../../shared/primitives/values'
import {
  notificationThreadKind,
  notificationThreadNumber,
} from '../domain/notifications-notification.aggregates'
import type { NotificationStore } from '../domain/notifications-notification.repositories'
import {
  repositorySubscriptionKey,
  setRepositorySubscription,
  setThreadSubscription,
  threadSubscriptionKey,
} from '../domain/notifications-subscription.aggregates'
import { canSubscription } from '../domain/notifications-subscription.policies'

export type SubscriptionInput = {
  action?: string
  kind?: string
  ownerId?: string
  name?: string
  threadKind?: string
  threadNumber?: number | string
  state?: string
}

export async function subscription(
  store: NotificationStore,
  repoAccess: AnyRepositoryAccess,
  actor: string,
  input: SubscriptionInput,
  now: number,
  accessible?: AccessibleRepositories,
) {
  const actorId = uuidV4(actor)
  const { action } = input

  if (action === 'list') {
    if (!accessible) throw Error('Denied')
    const ids = new Set<string>((await accessible()).map((repo) => repo.repositoryId))
    const items = (await store.listSubscriptionsByAccount(actorId)).filter((item) =>
      ids.has(item.repositoryId),
    )
    items.sort((a, b) => b.updatedAt - a.updatedAt)
    return {
      items: items.map((item) => ({
        key: item.key,
        scope: item.scope,
        repositoryId: item.repositoryId,
        threadKind: item.threadKind,
        threadNumber: item.threadNumber,
        state: item.state,
        updatedAt: item.updatedAt,
      })),
    }
  }

  const kind = input.kind === 'organization' ? 'organization' : 'personal'
  const repo = await repoAccess(kind, input.ownerId ?? '', input.name ?? '')
  if (!canSubscription(repo.permission)) throw Error('Denied')

  if (action === 'get') {
    const repoSub = await store.getSubscription(
      repositorySubscriptionKey(actorId, repo.repositoryId),
    )
    let threadSub = null
    if (input.threadKind !== undefined && input.threadNumber !== undefined) {
      const tKind = notificationThreadKind(input.threadKind)
      const tNum = notificationThreadNumber(input.threadNumber)
      const found = await store.getSubscription(
        threadSubscriptionKey(actorId, tKind, repo.repositoryId, tNum),
      )
      threadSub = found?.state ?? null
    }
    return {
      repositoryId: repo.repositoryId,
      repository: repoSub?.state ?? null,
      thread: threadSub,
      nextThread:
        input.threadKind !== undefined && input.threadNumber !== undefined
          ? threadSub === 'watching'
            ? 'ignored'
            : 'watching'
          : null,
    }
  }

  if (action === 'watchers') {
    const subs = await store.listSubscriptionsForRepository(repo.repositoryId)
    const watching = subs
      .filter((item) => item.state === 'watching')
      .sort((a, b) => b.updatedAt - a.updatedAt)
    return {
      repositoryId: repo.repositoryId,
      count: watching.length,
      items: watching.map((item) => ({
        accountId: item.accountId,
        updatedAt: item.updatedAt,
      })),
    }
  }

  if (action === 'setRepository') {
    const key = repositorySubscriptionKey(actorId, repo.repositoryId)
    const existing = await store.getSubscription(key)
    const next = setRepositorySubscription(existing, actorId, repo.repositoryId, input.state, now)
    if (existing?.state !== next.state) store.saveSubscription(next)
    return {
      key: next.key,
      scope: next.scope,
      repositoryId: next.repositoryId,
      state: next.state,
    }
  }

  if (action === 'setThread') {
    const tKind = notificationThreadKind(input.threadKind)
    const tNum = notificationThreadNumber(input.threadNumber)
    const key = threadSubscriptionKey(actorId, tKind, repo.repositoryId, tNum)
    const existing = await store.getSubscription(key)
    const next = setThreadSubscription(
      existing,
      actorId,
      repo.repositoryId,
      tKind,
      tNum,
      input.state,
      now,
    )
    store.saveSubscription(next)
    return {
      key: next.key,
      scope: next.scope,
      repositoryId: next.repositoryId,
      threadKind: next.threadKind,
      threadNumber: next.threadNumber,
      state: next.state,
    }
  }

  if (action === 'unsubscribe') {
    const key =
      input.threadKind !== undefined && input.threadNumber !== undefined
        ? threadSubscriptionKey(
            actorId,
            notificationThreadKind(input.threadKind),
            repo.repositoryId,
            notificationThreadNumber(input.threadNumber),
          )
        : repositorySubscriptionKey(actorId, repo.repositoryId)
    store.deleteSubscription(key)
    return { removed: true, key }
  }

  throw Error('Unknown operation')
}
