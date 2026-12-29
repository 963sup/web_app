import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import { discussion } from '../application/discussions-discussion.commands'

export type DiscussionsWorkspaceInput = {
  owner?: string
  repo?: string
  action?: string
  number?: number | string
  category?: string
  title?: string
  body?: string
  locked?: boolean
  commentId?: string | null
}

export async function handleDiscussionsWorkspace(
  deps: {
    discussions: Parameters<typeof discussion>[0]
    sequence: SequenceStore
    repoAccess: AnyRepositoryAccess
    directory: UserDirectoryPort
    emitActivity: NonNullable<Parameters<typeof discussion>[6]>['emitActivity']
  },
  actor: string,
  input: DiscussionsWorkspaceInput,
  now: number,
) {
  const { discussions, sequence, repoAccess, directory, emitActivity } = deps
  const resolved = await directory.resolveOwner(input.owner)
  const mentionedAccountIds =
    input.action === 'create' || input.action === 'comment'
      ? await directory.resolveMentions(input.body)
      : []
  const discussionResult = await discussion(
    discussions,
    sequence,
    repoAccess,
    actor,
    {
      action: input.action,
      kind: resolved.kind,
      ownerId: resolved.targetId,
      ownerHandle: resolved.slug,
      name: input.repo,
      number: input.number,
      category: input.category,
      title: input.title,
      body: input.body,
      locked: input.locked,
      commentId: input.commentId,
      mentionedAccountIds,
    },
    now,
    { emitActivity },
  )
  if (input.action === 'list' && 'items' in discussionResult) {
    const list = discussionResult as {
      repositoryId: string
      canModerate: boolean
      items: Array<{ author: string } & Record<string, unknown>>
    }
    const labels = new Map<string, string>()
    const resolveLabel = async (uid: string) => {
      const cached = labels.get(uid)
      if (cached) return cached
      const next = await directory.displayUser(uid)
      labels.set(uid, next)
      return next
    }
    return {
      ...list,
      items: await Promise.all(
        list.items.map(async (item) => ({
          ...item,
          authorLabel: await resolveLabel(item.author),
        })),
      ),
    }
  }
  if (input.action === 'view' && 'comments' in discussionResult && discussionResult.comments) {
    return {
      ...discussionResult,
      discussion: {
        ...discussionResult.discussion,
        authorLabel: await directory.displayUser(discussionResult.discussion.author),
      },
      comments: await Promise.all(
        discussionResult.comments.map(async (c) => ({
          ...c,
          authorLabel: await directory.displayUser(c.author),
        })),
      ),
    }
  }
  return discussionResult
}
