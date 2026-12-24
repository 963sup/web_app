import type { AnyRepositoryAccess } from '../../collaboration/contracts/repository-access.query.contract'
import { uuidV4 } from '../../../shared/primitives/values'
import { notificationThreadKind, notificationThreadNumber } from '../domain/notification.aggregate'
import type { NotificationStore } from '../domain/notification.repository'
import {
  repositorySubscriptionKey,
  setRepositorySubscription,
  setThreadSubscription,
  threadSubscriptionKey,
} from '../domain/subscription.aggregate'
import { assertSubscriptionAuthorized } from '../domain/subscription.policy'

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
) {
  const actorId = uuidV4(actor)
  const { action } = input

  if (action === 'list') {
    const items = await store.listSubscriptionsByAccount(actorId)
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
  assertSubscriptionAuthorized(repo.permission)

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
    }
  }

  if (action === 'setRepository') {
    const key = repositorySubscriptionKey(actorId, repo.repositoryId)
    const existing = await store.getSubscription(key)
    const next = setRepositorySubscription(existing, actorId, repo.repositoryId, input.state, now)
    store.saveSubscription(next)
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
