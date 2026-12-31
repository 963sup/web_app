import type { MyWorkFeedDto } from './my-work-feed.dtos'
import {
  either,
  endpoint,
  flag,
  list,
  nil,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'
import type { Check } from '../../../shared/primitives/schema'

const readMyWorkFeedDto: Check<MyWorkFeedDto> = either(
  shape({
    kind: one('issues'),
    items: list(
      shape({
        id: text,
        owner: text,
        repo: text,
        archived: flag,
        number: numeric,
        title: text,
        state: one('closed', 'open'),
        authorLabel: text,
        labels: list(text),
        assigneeLabels: list(text),
        commentCount: numeric,
        milestoneNumber: either(nil, numeric),
        createdAt: numeric,
        updatedAt: numeric,
      }),
    ),
    nextCursor: either(nil, text),
    facets: shape({
      repositories: list(shape({ key: text, owner: text, repo: text, archived: flag })),
      labels: list(text),
      authors: list(shape({ id: text, label: text })),
      assignees: list(shape({ id: text, label: text })),
    }),
  }),
  shape({
    kind: one('discussions'),
    items: list(
      shape({
        id: text,
        owner: text,
        repo: text,
        archived: flag,
        number: numeric,
        category: one('general', 'qna', 'ideas', 'announcements'),
        title: text,
        authorLabel: text,
        locked: flag,
        answered: flag,
        createdAt: numeric,
        updatedAt: numeric,
      }),
    ),
    nextCursor: either(nil, text),
    facets: shape({
      repositories: list(shape({ key: text, owner: text, repo: text, archived: flag })),
      categories: list(one('general', 'qna', 'ideas', 'announcements')),
      authors: list(shape({ id: text, label: text })),
    }),
  }),
)
const optionalText = optional(text)
export const myWorkApi = {
  myWork: {
    '': endpoint(
      {
        kind: one('issues', 'discussions'),
        repository: optionalText,
        search: optionalText,
        sort: optional(one('updated', 'created')),
        cursor: optionalText,
        limit: optional(numeric),
        state: optional(one('all', 'closed', 'open')),
        scope: optional(one('all', 'assigned', 'created')),
        label: optionalText,
        author: optionalText,
        assignee: optionalText,
        category: optional(one('all', 'general', 'qna', 'ideas', 'announcements')),
        answered: optional(one('all', 'answered', 'unanswered')),
        locked: optional(one('all', 'locked', 'unlocked')),
      },
      readMyWorkFeedDto,
    ),
  },
}
