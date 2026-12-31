import type { Value } from '../../../shared/primitives/schema'
import {
  either,
  flag,
  list,
  nil,
  numeric,
  one,
  shape,
  text,
} from '../../../shared/primitives/schema'

export const readDiscussionListView = shape({
  canCreate: flag,
  repositoryId: text,
  canModerate: flag,
  items: list(
    shape({
      id: text,
      number: numeric,
      category: one('general', 'qna', 'ideas', 'announcements'),
      title: text,
      authorLabel: text,
      locked: flag,
      answered: flag,
      createdAt: numeric,
    }),
  ),
})
export const readDiscussionDetailView = shape({
  discussion: shape({
    id: text,
    number: numeric,
    category: one('general', 'qna', 'ideas', 'announcements'),
    title: text,
    body: text,
    author: text,
    authorLabel: text,
    locked: flag,
    answerCommentId: either(nil, text),
    createdAt: numeric,
  }),
  comments: list(
    shape({
      answerAction: either(nil, shape({ commentId: either(nil, text) })),
      id: text,
      author: text,
      authorLabel: text,
      body: text,
      createdAt: numeric,
    }),
  ),
  canModerate: flag,
  nextLocked: either(nil, flag),
  canEdit: flag,
  canComment: flag,
})
export type DiscussionListView = Value<typeof readDiscussionListView>
export type DiscussionDetailView = Value<typeof readDiscussionDetailView>
