import { infiniteQueryOptions } from '@tanstack/react-query'
import type { MyWorkFeedDto, MyWorkKind } from '../application/my-work-feed.dtos'
import type { MyWorkFeedRequest } from '../application/my-work-api.dtos'

export type MyWorkFiltersState = Required<Omit<MyWorkFeedRequest, 'kind' | 'cursor' | 'limit'>>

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
