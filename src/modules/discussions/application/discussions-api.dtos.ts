import { readDiscussionDetailView, readDiscussionListView } from './discussions-workspace.dtos'
import type { Commands } from '../../../shared/primitives/schema'
import {
  either,
  endpoint,
  flag,
  nil,
  numeric,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

const repo = { owner: text, repo: text }
const number = either(numeric, text)
const thread = { ...repo, number }
const created = shape({ number: numeric, id: text })
const numbered = shape({ number: numeric })
const identified = shape({ id: text })
const optionalText = optional(text)
const post = { ...repo, title: text, body: optionalText, category: optionalText }
export const discussionsApi = {
  discussion: {
    list: endpoint(repo, readDiscussionListView),
    view: endpoint(thread, readDiscussionDetailView),
    create: endpoint(post, created),
    edit: endpoint({ ...post, number }, numbered),
    answer: endpoint(
      { ...thread, commentId: either(text, nil) },
      shape({ number: numeric, answerCommentId: either(text, nil) }),
    ),
    lock: endpoint({ ...thread, locked: flag }, shape({ number: numeric, locked: flag })),
    comment: endpoint({ ...thread, body: text }, identified),
  },
}
export type DiscussionCommand = Commands<
  typeof discussionsApi.discussion,
  'owner' | 'repo' | 'number',
  'comment' | 'edit' | 'lock' | 'answer'
>
