import type { AnyRepositoryAccess } from '../../collaboration/contracts/repository-access.query.contract'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import {
  createDiscussionComment,
  discussionNumber,
  editDiscussion,
  setDiscussionAnswer,
  setDiscussionLocked,
  startDiscussion,
} from '../domain/discussion.aggregate'
import type { DiscussionStore } from '../domain/discussion.repository'

export type DiscussionInput = {
  action?: string
  kind?: string
  ownerId?: string
  name?: string
  number?: number | string
  category?: string
  title?: string
  body?: string
  locked?: boolean
  commentId?: string | null
}

export async function discussion(
  store: DiscussionStore,
  sequence: SequenceStore,
  repoAccess: AnyRepositoryAccess,
  actor: string,
  input: DiscussionInput,
  now: number,
) {
  const kind = input.kind === 'organization' ? 'organization' : 'personal'
  const repo = await repoAccess(kind, input.ownerId ?? '', input.name ?? '')
  const canModerate = repo.permission === 'write' || repo.permission === 'admin'
  const { action } = input

  if (action === 'list') {
    const items = await store.list(repo.repositoryId)
    items.sort((a, b) => b.number - a.number)
    return {
      repositoryId: repo.repositoryId,
      canModerate,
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
    if (input.category === 'announcements' && !canModerate) throw Error('Denied')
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
    return { number: created.number, id: created.id }
  }

  const num = discussionNumber(input.number)
  const existing = await store.byNumber(repo.repositoryId, num)
  if (!existing) throw Error('Not found')

  if (action === 'view') {
    const comments = await store.comments(existing.id)
    comments.sort((a, b) => a.createdAt - b.createdAt)
    return {
      discussion: existing,
      comments,
      canModerate,
      canEdit: canModerate || existing.author === actor,
      canComment: !existing.locked || canModerate,
    }
  }

  if (action === 'comment') {
    if (existing.locked && !canModerate) throw Error('Locked')
    const created = createDiscussionComment(
      crypto.randomUUID(),
      existing.id,
      actor,
      input.body,
      now,
    )
    store.addComment(created)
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
    if (targetId !== null) {
      const comments = await store.comments(existing.id)
      if (!comments.some((c) => c.id === targetId)) throw Error('Not found')
    }
    const updated = setDiscussionAnswer(existing, targetId, now)
    store.save(updated)
    return { number: updated.number, answerCommentId: updated.answerCommentId }
  }

  throw Error('Unknown operation')
}
