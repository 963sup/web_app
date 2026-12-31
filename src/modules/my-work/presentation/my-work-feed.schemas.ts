import {
  readMyWorkDiscussionAnswered,
  readMyWorkDiscussionCategory,
  readMyWorkDiscussionLocked,
  readMyWorkIssueScope,
  readMyWorkIssueState,
  readMyWorkSort,
} from '../application/my-work-feed.dtos'

export function parseWorkFilters(search: Record<string, unknown>) {
  const str = (key: string) => (typeof search[key] === 'string' ? search[key].trim() : undefined)
  const { sort, state, scope, category, answered, locked } = search
  return {
    ...(str('repository') ? { repository: str('repository') } : {}),
    ...(str('search') ? { search: str('search') } : {}),
    ...(readMyWorkSort(sort) ? { sort } : {}),
    ...(readMyWorkIssueState(state) ? { state } : {}),
    ...(readMyWorkIssueScope(scope) ? { scope } : {}),
    ...(str('label') ? { label: str('label') } : {}),
    ...(str('author') ? { author: str('author') } : {}),
    ...(str('assignee') ? { assignee: str('assignee') } : {}),
    ...(readMyWorkDiscussionCategory(category) ? { category } : {}),
    ...(readMyWorkDiscussionAnswered(answered) ? { answered } : {}),
    ...(readMyWorkDiscussionLocked(locked) ? { locked } : {}),
  }
}
