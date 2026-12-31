import { infiniteQueryOptions } from '@tanstack/react-query'
import type {
  MyWorkDiscussionAnswered,
  MyWorkDiscussionCategory,
  MyWorkDiscussionLocked,
  MyWorkFeedDto,
  MyWorkIssueScope,
  MyWorkIssueState,
  MyWorkKind,
  MyWorkSort,
} from '../application/my-work-feed.dtos'

export type MyWorkFiltersState = {
  repository: string
  search: string
  sort: MyWorkSort
  state: MyWorkIssueState
  scope: MyWorkIssueScope
  label: string
  author: string
  assignee: string
  category: MyWorkDiscussionCategory
  answered: MyWorkDiscussionAnswered
  locked: MyWorkDiscussionLocked
}

export function myWorkFeedQueryOptions(
  userId: string,
  kind: MyWorkKind,
  filters: MyWorkFiltersState,
  fetcher: (cursor?: string) => Promise<MyWorkFeedDto>,
  enabled = true,
) {
  return infiniteQueryOptions({
    queryKey: ['my-work', userId, kind, filters] as const,
    initialPageParam: '',
    queryFn: ({ pageParam }) => fetcher(pageParam || undefined),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled,
  })
}
