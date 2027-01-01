import type { Requests } from '../../../shared/primitives/schema'
import {
  readMyWorkDiscussionAnswered,
  readMyWorkDiscussionCategory,
  readMyWorkDiscussionLocked,
  readMyWorkFeedDto,
  readMyWorkIssueScope,
  readMyWorkIssueState,
  readMyWorkKind,
  readMyWorkSort,
} from './my-work-feed.dtos'

import { endpoint, numeric, optional, text } from '../../../shared/primitives/schema'

const optionalText = optional(text)
export const myWorkApi = {
  myWork: {
    '': endpoint(
      {
        kind: readMyWorkKind,
        repository: optionalText,
        search: optionalText,
        sort: optional(readMyWorkSort),
        cursor: optionalText,
        limit: optional(numeric),
        state: optional(readMyWorkIssueState),
        scope: optional(readMyWorkIssueScope),
        label: optionalText,
        author: optionalText,
        assignee: optionalText,
        category: optional(readMyWorkDiscussionCategory),
        answered: optional(readMyWorkDiscussionAnswered),
        locked: optional(readMyWorkDiscussionLocked),
      },
      readMyWorkFeedDto,
    ),
  },
}

export type MyWorkFeedRequest = Omit<Requests<typeof myWorkApi>, 'op' | 'action'>
