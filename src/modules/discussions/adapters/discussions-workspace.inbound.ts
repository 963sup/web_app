import type { RepositoryAuthorization } from '../../authorization/contracts'
import type { UserDirectoryPort } from '../../identity/contracts'
import type { Requests } from '../../../shared/primitives/schema'
import type { discussionsApi } from '../application/discussions-api.dtos'
import type {
  DiscussionDetailView,
  DiscussionListView,
} from '../application/discussions-workspace.dtos'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import { discussion } from '../application/discussions-discussion.commands'

type DiscussionsWorkspaceInput = Requests<typeof discussionsApi>

export async function handleDiscussionsWorkspace(
  deps: {
    discussions: Parameters<typeof discussion>[0]
    sequence: SequenceStore
    repoAccess: RepositoryAuthorization
    directory: UserDirectoryPort
    emitActivity: NonNullable<Parameters<typeof discussion>[6]>['emitActivity']
  },
  actor: string,
  input: DiscussionsWorkspaceInput,
  now: number,
) {
  const { discussions, sequence, repoAccess, directory, emitActivity } = deps
  const resolved = await directory.resolveOwner(input.owner)
  const discussionResult = await discussion(
    discussions,
    sequence,
    repoAccess,
    actor,
    {
      ...input,
      kind: resolved.kind,
      ownerId: resolved.targetId,
      ownerHandle: resolved.slug,
      name: input.repo,
    },
    now,
    { emitActivity, resolveMentions: directory.resolveMentions },
  )
  async function withAuthor<T extends { author: string }>(item: T) {
    return { ...item, authorLabel: await directory.displayUser(item.author) }
  }
  if (input.action === 'list' && 'items' in discussionResult) {
    return {
      ...discussionResult,
      items: await Promise.all(discussionResult.items.map(withAuthor)),
    } satisfies DiscussionListView
  }
  if (input.action === 'view' && 'comments' in discussionResult) {
    return {
      ...discussionResult,
      discussion: await withAuthor(discussionResult.discussion),
      comments: await Promise.all(discussionResult.comments.map(withAuthor)),
    } satisfies DiscussionDetailView
  }
  return discussionResult
}
