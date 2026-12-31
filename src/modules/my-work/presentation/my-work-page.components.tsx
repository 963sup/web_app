import type {
  MyWorkDiscussionItemDto,
  MyWorkFeedDto,
  MyWorkIssueItemDto,
} from '../application/my-work-feed.dtos'
import { useInfiniteQuery } from '@tanstack/react-query'
import { MyWorkFeed } from './my-work-feed.components'
import { myWorkFeedQueryOptions } from './my-work-feed.query-options'
import type { MyWorkFiltersState } from './my-work-feed.query-options'

const defaultWorkFilters: MyWorkFiltersState = {
  repository: '',
  search: '',
  sort: 'updated',
  state: 'open',
  scope: 'all',
  label: '',
  author: '',
  assignee: '',
  category: 'all',
  answered: 'all',
  locked: 'all',
}

export function buildWorkPayload(
  kind: 'issues' | 'discussions',
  filters: MyWorkFiltersState,
  cursor?: string,
) {
  return {
    op: 'myWork' as const,
    kind,
    ...(filters.repository ? { repository: filters.repository } : {}),
    ...(filters.search ? { search: filters.search } : {}),
    ...(filters.sort !== 'updated' ? { sort: filters.sort } : {}),
    ...(filters.author ? { author: filters.author } : {}),
    ...(kind === 'issues'
      ? {
          state: filters.state,
          scope: filters.scope,
          ...(filters.label ? { label: filters.label } : {}),
          ...(filters.assignee ? { assignee: filters.assignee } : {}),
        }
      : {
          category: filters.category,
          answered: filters.answered,
          locked: filters.locked,
          scope: filters.scope === 'created' ? ('created' as const) : ('all' as const),
        }),
    ...(cursor ? { cursor } : {}),
  }
}

export function useMyWorkPage(
  userId: string,
  section: 'issues' | 'discussions' | null,
  searchParams: Partial<MyWorkFiltersState>,
  callWorkspace: (input: ReturnType<typeof buildWorkPayload>) => Promise<MyWorkFeedDto>,
  onChange: (search: Partial<MyWorkFiltersState> & { section: 'issues' | 'discussions' }) => void,
) {
  const isWorkFeed = !!section
  const filters: MyWorkFiltersState = { ...defaultWorkFilters, ...searchParams }
  if (section === 'discussions' && filters.scope === 'assigned') filters.scope = 'all'
  const kind = section ?? 'issues'
  const workFeed = useInfiniteQuery(
    myWorkFeedQueryOptions(
      userId,
      kind,
      filters,
      (cursor) => callWorkspace(buildWorkPayload(kind, filters, cursor)),
      isWorkFeed && typeof window !== 'undefined',
    ),
  )
  const pages = workFeed.data?.pages ?? []
  const activeExtraItems = pages
    .slice(1)
    .flatMap<MyWorkIssueItemDto | MyWorkDiscussionItemDto>((page) => page.items)
  function updateWorkFilters(patch: Partial<MyWorkFiltersState>) {
    const next = { ...filters, ...patch }
    onChange({
      section: section ?? 'issues',
      ...(next.repository ? { repository: next.repository } : {}),
      ...(next.search ? { search: next.search } : {}),
      ...(next.sort !== 'updated' ? { sort: next.sort } : {}),
      ...(next.author ? { author: next.author } : {}),
      ...(section === 'issues'
        ? {
            ...(next.state !== 'open' ? { state: next.state } : {}),
            ...(next.scope !== 'all' ? { scope: next.scope } : {}),
            ...(next.label ? { label: next.label } : {}),
            ...(next.assignee ? { assignee: next.assignee } : {}),
          }
        : {
            ...(next.category !== 'all' ? { category: next.category } : {}),
            ...(next.answered !== 'all' ? { answered: next.answered } : {}),
            ...(next.locked !== 'all' ? { locked: next.locked } : {}),
            ...(next.scope === 'created' ? { scope: 'created' } : {}),
          }),
    })
  }
  return {
    refresh: () => void workFeed.refetch(),
    loading: workFeed.isFetching,
    content: section ? (
      <>
        {workFeed.isFetchNextPageError && (
          <p role="alert" className="text-sm text-destructive">
            無法載入更多項目，請稍後重試。
          </p>
        )}
        <MyWorkFeed
          kind={section}
          data={pages[0]}
          extraItems={activeExtraItems}
          loading={workFeed.isPending}
          error={workFeed.isError && !workFeed.isFetchNextPageError}
          loadingMore={workFeed.isFetching}
          nextCursor={pages.at(-1)?.nextCursor ?? null}
          filters={filters}
          repositories={pages[0]?.facets.repositories ?? []}
          onChangeFilters={updateWorkFilters}
          onResetFilters={() => updateWorkFilters(defaultWorkFilters)}
          onLoadMore={() => void workFeed.fetchNextPage()}
        />
      </>
    ) : null,
  }
}
