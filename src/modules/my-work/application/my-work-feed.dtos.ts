import {
  either,
  flag,
  nil,
  numeric,
  one,
  readonlyList,
  shape,
  text,
} from '../../../shared/primitives/schema'
import type { Value } from '../../../shared/primitives/schema'

const repositoryFacet = shape({ key: text, owner: text, repo: text, archived: flag })
const personFacet = shape({ id: text, label: text })
export const readMyWorkFeedDto = either(
  shape({
    kind: one('issues'),
    items: readonlyList(
      shape({
        id: text,
        owner: text,
        repo: text,
        archived: flag,
        number: numeric,
        title: text,
        state: one('closed', 'open'),
        authorLabel: text,
        labels: readonlyList(text),
        assigneeLabels: readonlyList(text),
        commentCount: numeric,
        milestoneNumber: either(nil, numeric),
        createdAt: numeric,
        updatedAt: numeric,
      }),
    ),
    nextCursor: either(nil, text),
    facets: shape({
      repositories: readonlyList(repositoryFacet),
      labels: readonlyList(text),
      authors: readonlyList(personFacet),
      assignees: readonlyList(personFacet),
    }),
  }),
  shape({
    kind: one('discussions'),
    items: readonlyList(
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
      repositories: readonlyList(repositoryFacet),
      categories: readonlyList(one('general', 'qna', 'ideas', 'announcements')),
      authors: readonlyList(personFacet),
    }),
  }),
)

export const readMyWorkKind = one('issues', 'discussions')
export type MyWorkKind = Value<typeof readMyWorkKind>
export const readMyWorkSort = one('updated', 'created')
export type MyWorkSort = Value<typeof readMyWorkSort>
export const readMyWorkIssueState = one('all', 'closed', 'open')
export type MyWorkIssueState = Value<typeof readMyWorkIssueState>
export const readMyWorkIssueScope = one('all', 'assigned', 'created')
export type MyWorkIssueScope = Value<typeof readMyWorkIssueScope>
export const readMyWorkDiscussionCategory = one('all', 'general', 'qna', 'ideas', 'announcements')
export type MyWorkDiscussionCategory = Value<typeof readMyWorkDiscussionCategory>
export const readMyWorkDiscussionAnswered = one('all', 'answered', 'unanswered')
export type MyWorkDiscussionAnswered = Value<typeof readMyWorkDiscussionAnswered>
export const readMyWorkDiscussionLocked = one('all', 'locked', 'unlocked')
export type MyWorkDiscussionLocked = Value<typeof readMyWorkDiscussionLocked>
export type MyWorkDiscussionScope = 'all' | 'created'

export type MyWorkFeedDto = Value<typeof readMyWorkFeedDto>
export type MyWorkIssuesPageDto = Extract<MyWorkFeedDto, { kind: 'issues' }>
export type MyWorkDiscussionsPageDto = Extract<MyWorkFeedDto, { kind: 'discussions' }>
export type MyWorkIssueItemDto = MyWorkIssuesPageDto['items'][number]
export type MyWorkDiscussionItemDto = MyWorkDiscussionsPageDto['items'][number]
export type MyWorkRepositoryFacet = MyWorkFeedDto['facets']['repositories'][number]
export type MyWorkUserFacet = MyWorkFeedDto['facets']['authors'][number]
