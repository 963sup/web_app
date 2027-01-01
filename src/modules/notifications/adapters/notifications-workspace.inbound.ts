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
    return notification(notifications, repoAccess, actor, input, now)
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
      ...input,
      kind: resolved.kind,
      ownerId: resolved.targetId,
      name: input.repo,
    },
    now,
  )
  if (input.action === 'watchers' && 'items' in result) {
    const watcherResult = result as {
      repositoryId: string
      count: number
      items: Array<{ accountId: string; updatedAt: number }>
    }
    const items = await Promise.all(
      watcherResult.items.map(async (item) => ({
        ...item,
        handle: await directory.displayUser(item.accountId),
      })),
    )
    return { ...watcherResult, items }
  }
  return result
}
