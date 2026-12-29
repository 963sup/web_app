import { queryOptions } from '@tanstack/react-query'
import type { MyWorkFeedDto, MyWorkKind } from '../application/my-work-feed.dtos'

export type MyWorkFiltersState = {
  repository: string
  search: string
  sort: 'updated' | 'created'
  state: 'open' | 'closed' | 'all'
  scope: 'all' | 'created' | 'assigned'
  label: string
  author: string
  assignee: string
  category: 'all' | 'general' | 'qna' | 'ideas' | 'announcements'
  answered: 'all' | 'answered' | 'unanswered'
  locked: 'all' | 'locked' | 'unlocked'
}

const myWorkQueryKeys = {
  all: ['my-work'] as const,
  feed: (userId: string, kind: MyWorkKind, filters: MyWorkFiltersState) =>
    ['my-work', userId, kind, filters] as const,
}

export function myWorkFeedQueryOptions(
  userId: string,
  kind: MyWorkKind,
  filters: MyWorkFiltersState,
  fetcher: () => Promise<MyWorkFeedDto>,
  enabled = true,
) {
  return queryOptions({
    queryKey: myWorkQueryKeys.feed(userId, kind, filters),
    queryFn: fetcher,
    enabled,
  })
}
