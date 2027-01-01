import type { Requests } from '../../../shared/primitives/schema'
import type { notificationsApi } from '../application/notifications-api.dtos'
import type {
  AccessibleRepositories,
  AnyRepositoryAccess,
} from '../../collaboration/ports/collaboration-repository-access.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import { notification } from '../application/notifications-notification.commands'
import { subscription } from '../application/notifications-subscription.commands'

type NotificationsWorkspaceInput = Requests<typeof notificationsApi>

export async function handleNotificationsWorkspace(
  deps: {
    notifications: Parameters<typeof notification>[0]
    repoAccess: AnyRepositoryAccess
    accessible: AccessibleRepositories
    directory: UserDirectoryPort
  },
  actor: string,
  input: NotificationsWorkspaceInput,
  now: number,
) {
  const { notifications, repoAccess, directory } = deps

  if (input.op === 'notification') {
    return notification(
      notifications,
      repoAccess,
      actor,
      {
        action: input.action,
        id: input.id,
        expectedEvent: input.expectedEvent,
        ids: input.ids,
        repositoryId: input.repositoryId,
        unreadOnly: input.unreadOnly,
        includeDone: input.includeDone,
        view: input.view,
        cursor: input.cursor,
        term: input.term,
        limit: input.limit,
        preferences: input.preferences,
      },
      now,
    )
  }

  if (input.action === 'list') {
    return subscription(notifications, repoAccess, actor, { action: 'list' }, now, deps.accessible)
  }
  const resolved = await directory.resolveOwner(input.owner)
  const result = await subscription(
    notifications,
    repoAccess,
    actor,
    {
      action: input.action,
      kind: resolved.kind,
      ownerId: resolved.targetId,
      name: input.repo,
      threadKind: input.threadKind,
      threadNumber: input.threadNumber,
      state: input.state,
    },
    now,
  )
  if (input.action === 'watchers' && 'items' in result) {
    const watcherResult = result as {
      repositoryId: string
      count: number
      items: Array<{ accountId: string; updatedAt: number }>
    }
    const labels = new Map<string, string>()
    const items = await Promise.all(
      watcherResult.items.map(async (item) => {
        let handle = labels.get(item.accountId)
        if (!handle) {
          handle = await directory.displayUser(item.accountId)
          labels.set(item.accountId, handle)
        }
        return { ...item, handle }
      }),
    )
    return { ...watcherResult, items }
  }
  return result
}
