import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { DiscussionStore } from '../domain/discussions-discussion.repositories'

export async function discussionList(
  store: Pick<DiscussionStore, 'list'>,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  archived: boolean,
  canModerate: boolean,
) {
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
export async function discussionView(
  store: Pick<DiscussionStore, 'comments'>,
  actor: string,
  existing: NonNullable<Awaited<ReturnType<DiscussionStore['byNumber']>>>,
  archived: boolean,
  canModerate: boolean,
) {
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
