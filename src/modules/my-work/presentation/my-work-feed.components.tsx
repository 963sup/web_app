import { Button } from '@/interfaces/shadcn/button'
import { formatRelativeAge } from '@/interfaces/shadcn/format'
import { Icon } from '@/interfaces/shadcn/icon'
import type { IconName } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/interfaces/shadcn/sheet'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type {
  MyWorkDiscussionItemDto,
  MyWorkFeedDto,
  MyWorkIssueItemDto,
  MyWorkKind,
  MyWorkRepositoryFacet,
} from '../application/my-work-feed.dtos'
import type { MyWorkFiltersState } from './my-work-feed.query-options'

const categoryLabels: Record<string, string> = {
  all: '全部',
  general: '一般',
  qna: '問答',
  ideas: '提案',
  announcements: '公告',
}

const categoryIcons: Record<string, IconName> = {
  general: 'message-square',
  qna: 'circle-dot',
  ideas: 'zap',
  announcements: 'bell',
}

function countActiveAdvanced(kind: MyWorkKind, filters: MyWorkFiltersState) {
  let count = 0
  if (filters.repository) count += 1
  if (filters.author) count += 1
  if (filters.sort !== 'updated') count += 1
  if (kind === 'issues') {
    if (filters.label) count += 1
    if (filters.assignee) count += 1
  } else {
    if (filters.category !== 'all') count += 1
    if (filters.answered !== 'all') count += 1
    if (filters.locked !== 'all') count += 1
  }
  return count
}

function IssueRow({ item }: { item: MyWorkIssueItemDto }) {
  return (
    <Link
      to="/$owner/$repo/issues/$number"
      params={{ owner: item.owner, repo: item.repo, number: String(item.number) }}
      className="flex min-h-14 items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
    >
      <Icon
        name={item.state === 'open' ? 'circle-dot' : 'check'}
        className={
          item.state === 'open'
            ? 'mt-0.5 size-4 shrink-0 text-emerald-400'
            : 'mt-0.5 size-4 shrink-0 text-violet-400'
        }
      />
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">
            {item.owner}/{item.repo} #{item.number}
            {item.archived ? ' · 已封存' : ''}
          </span>
          <span className="shrink-0 tabular-nums">{formatRelativeAge(item.updatedAt)}</span>
        </div>
        <p className="line-clamp-2 text-sm font-medium leading-snug text-foreground">
          {item.title}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[
            item.authorLabel,
            `留言 ${item.commentCount}`,
            item.assigneeLabels.length ? '指派 ' + item.assigneeLabels.join('、') : null,
            ...item.labels,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </Link>
  )
}

function DiscussionRow({ item }: { item: MyWorkDiscussionItemDto }) {
  return (
    <Link
      to="/$owner/$repo/discussions/$number"
      params={{ owner: item.owner, repo: item.repo, number: String(item.number) }}
      className="flex min-h-14 items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
    >
      <Icon
        name={categoryIcons[item.category] ?? 'message-square'}
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
      />
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">
            {item.owner}/{item.repo} · {categoryLabels[item.category]}
            {item.archived ? ' · 已封存' : ''}
          </span>
          <span className="shrink-0 tabular-nums">{formatRelativeAge(item.updatedAt)}</span>
        </div>
        <p className="line-clamp-2 text-sm font-medium leading-snug text-foreground">
          {item.title}{' '}
          <span className="font-mono font-normal text-muted-foreground tabular-nums">
            #{item.number}
          </span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[item.authorLabel, item.answered ? '已採納解答' : null, item.locked ? '已鎖定' : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </Link>
  )
}

export function MyWorkFeed({
  kind,
  data,
  extraItems,
  loading,
  error,
  loadingMore,
  nextCursor,
  filters,
  repositories,
  onChangeFilters,
  onResetFilters,
  onLoadMore,
}: {
  kind: MyWorkKind
  data: MyWorkFeedDto | undefined
  extraItems: ReadonlyArray<MyWorkIssueItemDto | MyWorkDiscussionItemDto>
  loading: boolean
  error: boolean
  loadingMore: boolean
  nextCursor: string | null
  filters: MyWorkFiltersState
  repositories: ReadonlyArray<MyWorkRepositoryFacet>
  onChangeFilters: (patch: Partial<MyWorkFiltersState>) => void
  onResetFilters: () => void
  onLoadMore: () => void
}) {
  const [searchOpen, setSearchOpen] = useState(Boolean(filters.search))
  const [sheetOpen, setSheetOpen] = useState(false)
  const [draftSearch, setDraftSearch] = useState(filters.search)
  const activeCount = countActiveAdvanced(kind, filters)
  const baseItems = data?.items ?? []
  const items = [...baseItems, ...extraItems]
  const issueFacets = data?.kind === 'issues' ? data.facets : null
  const discussionFacets = data?.kind === 'discussions' ? data.facets : null

  return (
    <section
      className="grid min-w-0 gap-3"
      aria-label={kind === 'issues' ? '跨儲存庫議題' : '跨儲存庫討論'}
    >
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {kind === 'issues' ? (
          <>
            <NativeSelect
              aria-label="議題狀態"
              size="sm"
              value={filters.state}
              onChange={(event) => {
                const value = event.target.value
                if (value === 'open' || value === 'closed' || value === 'all') {
                  onChangeFilters({ state: value })
                }
              }}
              className="shrink-0"
            >
              <NativeSelectOption value="open">開啟中</NativeSelectOption>
              <NativeSelectOption value="closed">已關閉</NativeSelectOption>
              <NativeSelectOption value="all">全部狀態</NativeSelectOption>
            </NativeSelect>
            <NativeSelect
              aria-label="個人範圍"
              size="sm"
              value={filters.scope}
              onChange={(event) => {
                const value = event.target.value
                if (value === 'all' || value === 'created' || value === 'assigned') {
                  onChangeFilters({ scope: value })
                }
              }}
              className="shrink-0"
            >
              <NativeSelectOption value="all">全部</NativeSelectOption>
              <NativeSelectOption value="created">我建立的</NativeSelectOption>
              <NativeSelectOption value="assigned">指派給我</NativeSelectOption>
            </NativeSelect>
          </>
        ) : (
          <>
            <NativeSelect
              aria-label="討論分類"
              size="sm"
              value={filters.category}
              onChange={(event) => {
                const value = event.target.value
                if (
                  value === 'all' ||
                  value === 'general' ||
                  value === 'qna' ||
                  value === 'ideas' ||
                  value === 'announcements'
                ) {
                  onChangeFilters({ category: value })
                }
              }}
              className="shrink-0"
            >
              {(['all', 'general', 'qna', 'ideas', 'announcements'] as const).map((cat) => (
                <NativeSelectOption key={cat} value={cat}>
                  {cat === 'all' ? '全部分類' : categoryLabels[cat]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="解答狀態"
              size="sm"
              value={filters.answered}
              onChange={(event) => {
                const value = event.target.value
                if (value === 'all' || value === 'answered' || value === 'unanswered') {
                  onChangeFilters({ answered: value })
                }
              }}
              className="shrink-0"
            >
              <NativeSelectOption value="all">全部狀態</NativeSelectOption>
              <NativeSelectOption value="unanswered">未解答</NativeSelectOption>
              <NativeSelectOption value="answered">已解答</NativeSelectOption>
            </NativeSelect>
            <Button
              type="button"
              size="sm"
              variant={filters.scope === 'created' ? 'secondary' : 'outline'}
              className="h-7 shrink-0 whitespace-nowrap text-xs"
              onClick={() =>
                onChangeFilters({ scope: filters.scope === 'created' ? 'all' : 'created' })
              }
            >
              我發起的
            </Button>
          </>
        )}

        <Button
          type="button"
          size="sm"
          variant={searchOpen || filters.search ? 'secondary' : 'outline'}
          aria-label="搜尋"
          className="h-7 shrink-0 gap-1 whitespace-nowrap text-xs"
          onClick={() => {
            if (searchOpen) {
              setSearchOpen(false)
              setDraftSearch('')
              if (filters.search) onChangeFilters({ search: '' })
            } else {
              setDraftSearch(filters.search)
              setSearchOpen(true)
            }
          }}
        >
          <Icon name="search" className="size-3.5" />
          搜尋
        </Button>

        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger
            render={
              <Button
                type="button"
                size="sm"
                variant={activeCount > 0 ? 'secondary' : 'outline'}
                className="h-7 shrink-0 gap-1 whitespace-nowrap text-xs"
              />
            }
          >
            <Icon name="sliders" className="size-3.5" />
            篩選{activeCount > 0 ? ` (${activeCount})` : ''}
          </SheetTrigger>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>進階篩選</SheetTitle>
              <SheetDescription>
                {kind === 'issues'
                  ? '依儲存庫、標籤、建立者、指派對象與排序篩選議題'
                  : '依儲存庫、建立者、鎖定狀態與排序篩選討論'}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-3 px-4 pb-6">
              <label className="grid gap-1 text-xs text-muted-foreground">
                <span>儲存庫</span>
                <NativeSelect
                  value={filters.repository}
                  onChange={(event) => onChangeFilters({ repository: event.target.value })}
                  className="w-full"
                >
                  <NativeSelectOption value="">全部儲存庫</NativeSelectOption>
                  {repositories.map((repo) => (
                    <NativeSelectOption key={repo.key} value={repo.key}>
                      {repo.key}
                      {repo.archived ? '（已封存）' : ''}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </label>

              {kind === 'issues' && (
                <>
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    <span>標籤</span>
                    <NativeSelect
                      value={filters.label}
                      onChange={(event) => onChangeFilters({ label: event.target.value })}
                      className="w-full"
                    >
                      <NativeSelectOption value="">全部標籤</NativeSelectOption>
                      {(issueFacets?.labels ?? []).map((label) => (
                        <NativeSelectOption key={label} value={label}>
                          {label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    <span>指派對象</span>
                    <NativeSelect
                      value={filters.assignee}
                      onChange={(event) => onChangeFilters({ assignee: event.target.value })}
                      className="w-full"
                    >
                      <NativeSelectOption value="">不限</NativeSelectOption>
                      {(issueFacets?.assignees ?? []).map((user) => (
                        <NativeSelectOption key={user.id} value={user.id}>
                          {user.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </label>
                </>
              )}

              {kind === 'discussions' && (
                <label className="grid gap-1 text-xs text-muted-foreground">
                  <span>鎖定狀態</span>
                  <NativeSelect
                    value={filters.locked}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value === 'all' || value === 'locked' || value === 'unlocked') {
                        onChangeFilters({ locked: value })
                      }
                    }}
                    className="w-full"
                  >
                    <NativeSelectOption value="all">全部</NativeSelectOption>
                    <NativeSelectOption value="unlocked">未鎖定</NativeSelectOption>
                    <NativeSelectOption value="locked">已鎖定</NativeSelectOption>
                  </NativeSelect>
                </label>
              )}

              <label className="grid gap-1 text-xs text-muted-foreground">
                <span>建立者</span>
                <NativeSelect
                  value={filters.author}
                  onChange={(event) => onChangeFilters({ author: event.target.value })}
                  className="w-full"
                >
                  <NativeSelectOption value="">不限</NativeSelectOption>
                  {(kind === 'issues' ? issueFacets?.authors : discussionFacets?.authors)?.map(
                    (user) => (
                      <NativeSelectOption key={user.id} value={user.id}>
                        {user.label}
                      </NativeSelectOption>
                    ),
                  )}
                </NativeSelect>
              </label>

              <label className="grid gap-1 text-xs text-muted-foreground">
                <span>排序</span>
                <NativeSelect
                  value={filters.sort}
                  onChange={(event) => {
                    const value = event.target.value
                    if (value === 'updated' || value === 'created') {
                      onChangeFilters({ sort: value })
                    }
                  }}
                  className="w-full"
                >
                  <NativeSelectOption value="updated">最近更新</NativeSelectOption>
                  <NativeSelectOption value="created">最新建立</NativeSelectOption>
                </NativeSelect>
              </label>

              <div className="flex items-center justify-between gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onResetFilters()
                    setDraftSearch('')
                  }}
                >
                  重設條件
                </Button>
                <Button type="button" size="sm" onClick={() => setSheetOpen(false)}>
                  完成
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {searchOpen && (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            onChangeFilters({ search: draftSearch.trim() })
          }}
        >
          <Input
            type="search"
            value={draftSearch}
            onChange={(event) => setDraftSearch(event.target.value)}
            placeholder={
              kind === 'issues' ? '搜尋議題標題、標籤或 #編號' : '搜尋討論標題、分類或 #編號'
            }
            aria-label="搜尋關鍵字"
            className="h-9 flex-1 text-xs"
          />
          <Button type="submit" size="sm" variant="secondary">
            套用
          </Button>
        </form>
      )}

      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">載入中...</p>
      ) : error ? (
        <p role="alert" className="py-6 text-center text-sm text-destructive">
          無法載入{kind === 'issues' ? '議題' : '討論'}清單，請稍後重試。
        </p>
      ) : items.length > 0 ? (
        <div className="grid gap-3">
          <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
            {kind === 'issues'
              ? (items as ReadonlyArray<MyWorkIssueItemDto>).map((item) => (
                  <IssueRow key={item.id} item={item} />
                ))
              : (items as ReadonlyArray<MyWorkDiscussionItemDto>).map((item) => (
                  <DiscussionRow key={item.id} item={item} />
                ))}
          </div>
          {nextCursor && (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingMore}
                onClick={onLoadMore}
              >
                {loadingMore ? '載入中...' : '載入更多'}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {repositories.length === 0
            ? `尚無可存取的儲存庫，請先於「儲存庫」建立後檢視${kind === 'issues' ? '議題' : '討論'}。`
            : `目前沒有符合條件的${kind === 'issues' ? '議題' : '討論'}。`}
        </p>
      )}
    </section>
  )
}
