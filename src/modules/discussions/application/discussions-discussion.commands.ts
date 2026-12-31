import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import type { DiscussionActivityEvent } from '../domain/discussions-discussion-activity.events'
import {
  createDiscussionComment,
  discussionNumber,
  editDiscussion,
  setDiscussionAnswer,
  setDiscussionLocked,
  startDiscussion,
} from '../domain/discussions-discussion.aggregates'
import type { DiscussionStore } from '../domain/discussions-discussion.repositories'

export type DiscussionInput = {
  action?: string
  kind?: string
  ownerId?: string
  ownerHandle?: string
  name?: string
  number?: number | string
  category?: string
  title?: string
  body?: string
  locked?: boolean
  commentId?: string | null
}

export type DiscussionCommandHooks = Readonly<{
  resolveMentions?: UserDirectoryPort['resolveMentions']
  emitActivity?: (event: DiscussionActivityEvent) => void
}>

export async function discussion(
  store: DiscussionStore,
  sequence: SequenceStore,
  repoAccess: AnyRepositoryAccess,
  actor: string,
  input: DiscussionInput,
  now: number,
  hooks?: DiscussionCommandHooks,
) {
  const kind = input.kind === 'organization' ? 'organization' : 'personal'
  const ownerId = input.ownerId ?? ''
  const ownerHandle = input.ownerHandle ?? ownerId
  const repo = await repoAccess(kind, ownerId, input.name ?? '')
  const archived = Boolean(repo.archived)
  const canModerate = !archived && repo.abilities.editIssue
  const { action } = input

  if (action === 'list') {
    const items = await store.list(repo.repositoryId)
    items.sort((a, b) => b.number - a.number)
    return {
      repositoryId: repo.repositoryId,
      canModerate,
      canCreate: !archived,
      archived,
      items: items.map((item) => ({
        id: item.id,
        number: item.number,
        category: item.category,
        title: item.title,
        author: item.author,
        locked: item.locked,
        answered: item.answerCommentId !== null,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
    }
  }

  if (action === 'create') {
    if (archived) throw Error('Repository archived')
    if (input.category === 'announcements' && !canModerate) throw Error('Denied')
    const mentionedAccountIds = (await hooks?.resolveMentions?.(input.body)) ?? []
    const num = await sequence.next('repo:' + repo.repositoryId + ':discussion')
    const created = startDiscussion(
      crypto.randomUUID(),
      repo.repositoryId,
      num,
      actor,
      input.category,
      input.title,
      input.body,
      now,
    )
    store.save(created)
    hooks?.emitActivity?.({
      eventId: crypto.randomUUID(),
      type: 'discussions.created',
      repositoryId: repo.repositoryId,
      ownerKind: kind,
      ownerId,
      ownerHandle,
      repoName: repo.name,
      discussionNumber: created.number,
      title: created.title,
      actor,
      mentionedAccountIds,
      threadAuthor: actor,
      participantIds: [actor],
      summary: '發起了討論 #' + created.number,
      occurredAt: now,
    })
    return { number: created.number, id: created.id }
  }

  const num = discussionNumber(input.number)
  const existing = await store.byNumber(repo.repositoryId, num)
  if (!existing) throw Error('Not found')

  if (action === 'view') {
    const canEdit = !archived && (canModerate || existing.author === actor)
    const canAnswer = canEdit && existing.category === 'qna'
    const comments = await store.comments(existing.id)
    comments.sort((a, b) => a.createdAt - b.createdAt)
    return {
      discussion: existing,
      comments: comments.map((comment) => ({
        ...comment,
        answerAction: canAnswer
          ? { commentId: existing.answerCommentId === comment.id ? null : comment.id }
          : null,
      })),
      canModerate,
      canEdit,
      nextLocked: canModerate ? !existing.locked : null,
      canComment: !archived && (!existing.locked || canModerate),
      archived,
    }
  }

  if (archived) throw Error('Repository archived')
  if (action === 'comment') {
    if (existing.locked && !canModerate) throw Error('Locked')
    const mentionedAccountIds = (await hooks?.resolveMentions?.(input.body)) ?? []
    const existingComments = await store.comments(existing.id)
    const created = createDiscussionComment(
      crypto.randomUUID(),
      existing.id,
      actor,
      input.body,
      now,
    )
    store.addComment(created)
    const participants = [
      ...new Set([existing.author, ...existingComments.map((c) => c.author), actor]),
    ]
    hooks?.emitActivity?.({
      eventId: crypto.randomUUID(),
      type: 'discussions.commented',
      repositoryId: repo.repositoryId,
      ownerKind: kind,
      ownerId,
      ownerHandle,
      repoName: repo.name,
      discussionNumber: existing.number,
      title: existing.title,
      actor,
      mentionedAccountIds,
      threadAuthor: existing.author,
      participantIds: participants,
      summary: '在討論 #' + existing.number + ' 新增了回覆',
      occurredAt: now,
    })
    return { id: created.id }
  }

  if (action === 'edit') {
    if (!canModerate && existing.author !== actor) throw Error('Denied')
    if (input.category === 'announcements' && !canModerate) throw Error('Denied')
    const updated = editDiscussion(existing, input.category, input.title, input.body, now)
    store.save(updated)
    return { number: updated.number }
  }

  if (action === 'lock') {
    if (!canModerate) throw Error('Denied')
    if (typeof input.locked !== 'boolean') throw Error('Invalid lock state')
    const updated = setDiscussionLocked(existing, input.locked, now)
    store.save(updated)
    return { number: updated.number, locked: updated.locked }
  }

  if (action === 'answer') {
    if (!canModerate && existing.author !== actor) throw Error('Denied')
    const targetId = input.commentId ?? null
    const existingComments = await store.comments(existing.id)
    if (targetId !== null && !existingComments.some((c) => c.id === targetId)) {
      throw Error('Not found')
    }
    const updated = setDiscussionAnswer(existing, targetId, now)
    store.save(updated)
    if (targetId !== null) {
      const participants = [
        ...new Set([existing.author, ...existingComments.map((c) => c.author), actor]),
      ]
      hooks?.emitActivity?.({
        eventId: crypto.randomUUID(),
        type: 'discussions.answered',
        repositoryId: repo.repositoryId,
        ownerKind: kind,
        ownerId,
        ownerHandle,
        repoName: repo.name,
        discussionNumber: updated.number,
        title: updated.title,
        actor,
        mentionedAccountIds: [],
        threadAuthor: existing.author,
        participantIds: participants,
        summary: '已標記討論 #' + updated.number + ' 最佳解答',
        occurredAt: now,
      })
    }
    return { number: updated.number, answerCommentId: updated.answerCommentId }
  }

  throw Error('Unknown operation')
}
