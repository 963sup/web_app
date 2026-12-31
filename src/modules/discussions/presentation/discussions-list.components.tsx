import { useMutation } from '@tanstack/react-query'
import type { DiscussionListView } from '../application/discussions-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import type { IconName } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { useHotkey } from '@tanstack/react-hotkeys'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { formatRelativeAge } from '@/interfaces/shadcn/format'

const categoryLabel: Record<string, string> = {
  all: '全部',
  general: '一般',
  qna: '問答',
  ideas: '提案',
  announcements: '公告',
}

const categoryIcon: Record<string, IconName> = {
  general: 'message-square',
  qna: 'circle-dot',
  ideas: 'zap',
  announcements: 'bell',
}

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

type Filters = { q?: string; filter?: string; unansweredOnly?: boolean; authorFilter?: string }
export function parseDiscussionsList(s: Record<string, unknown>): Filters {
  return {
    filter:
      typeof s.filter === 'string' && Object.keys(categoryLabel).includes(s.filter)
        ? s.filter
        : undefined,
    authorFilter: typeof s.authorFilter === 'string' ? s.authorFilter : undefined,
    q: typeof s.q === 'string' ? s.q : undefined,
    unansweredOnly: s.unansweredOnly === true || undefined,
  }
}
export function DiscussionsList({
  filters,
  setFilters,
  compose = false,
  owner,
  repo,
  data,
  onCreate,
}: {
  filters: Filters
  setFilters: (filters: Filters) => void
  compose?: boolean
  owner: string
  repo: string
  data: DiscussionListView
  onCreate: (payload: {
    category: string
    title: string
    body: string
  }) => Promise<{ number: number }>
}) {
  const [creating, setCreating] = useState(compose && data.canCreate)
  const searchInput = filters.q
  const searching = searchInput !== undefined
  const setSearchInput = (q: string | null) => setFilters({ ...filters, q: q ?? undefined })
  const [debouncedSearch] = useDebouncedValue(searchInput ?? '', { wait: 200 })
  const { filter = 'all', authorFilter = '', unansweredOnly = false } = filters
  const create = useMutation({ mutationFn: onCreate, onSuccess: () => setCreating(false) })
  const busy = create.isPending
  const searchRef = useRef<HTMLInputElement>(null)

  useHotkey('/', (event) => {
    event.preventDefault()
    if (searchRef.current) searchRef.current.focus()
    else setSearchInput('')
  })

  const authorOptions = [...new Set(data.items.map((item) => item.authorLabel))].sort()

  const normalizedQuery = searching ? debouncedSearch.trim().toLowerCase() : ''
  const visible = data.items.filter((item) => {
    if (filter !== 'all' && item.category !== filter) return false
    if (authorFilter && item.authorLabel !== authorFilter) return false
    if (unansweredOnly && item.answered) return false
    return [item.title, '#' + item.number, item.authorLabel, categoryLabel[item.category]].some(
      (text) => text.toLowerCase().includes(normalizedQuery),
    )
  })

  return (
    <div className="grid gap-3">
      <header className="flex min-h-11 items-center justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight text-foreground">討論</h1>
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            size="icon"
            variant={searching ? 'secondary' : 'ghost'}
            aria-label="搜尋討論"
            className="size-10"
            onClick={() => setSearchInput(searching ? null : '')}
          >
            <Icon name="search" className="size-5" />
          </Button>
          <Button
            type="button"
            size="icon"
            disabled={!data.canCreate || busy}
            variant={creating ? 'secondary' : 'ghost'}
            aria-label={creating ? '取消發起' : '發起討論'}
            className="size-10"
            onClick={() => setCreating((value) => !value)}
          >
            <Icon name="plus" className="size-5" />
          </Button>
        </div>
      </header>

      {searching && (
        <Input
          ref={searchRef}
          autoFocus
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="搜尋討論標題、建立者或 #編號（按 /）"
          aria-label="搜尋討論"
          className="h-9 text-xs"
        />
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <NativeSelect
          aria-label="分類篩選"
          value={filter}
          onChange={(e) => setFilters({ ...filters, filter: e.target.value })}
          className="h-8 shrink-0 text-xs"
        >
          {(['all', 'general', 'qna', 'ideas', 'announcements'] as const).map((tab) => (
            <NativeSelectOption key={tab} value={tab}>
              {tab === 'all' ? '分類：全部' : categoryLabel[tab]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {authorOptions.length > 0 && (
          <NativeSelect
            aria-label="建立者篩選"
            value={authorFilter}
            onChange={(e) => setFilters({ ...filters, authorFilter: e.target.value })}
            className="h-8 shrink-0 text-xs"
          >
            <NativeSelectOption value="">建立者</NativeSelectOption>
            {authorOptions.map((author) => (
              <NativeSelectOption key={author} value={author}>
                {author}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <Button
          type="button"
          size="sm"
          variant={unansweredOnly ? 'secondary' : 'outline'}
          className="h-8 shrink-0 whitespace-nowrap text-xs"
          onClick={() => setFilters({ ...filters, unansweredOnly: !unansweredOnly })}
        >
          未回答
        </Button>
      </div>

      {creating && data.canCreate && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            create.mutate({
              category: formValue(form, 'category'),
              title: formValue(form, 'title'),
              body: formValue(form, 'body'),
            })
          }}
        >
          {compose && (
            <p className="text-sm wrap-anywhere">
              將發佈至 {owner}/{repo} 的討論區，所有能讀取此儲存庫的人都能看到。請勿填寫機密資料。
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <NativeSelect name="category" defaultValue="general">
              <NativeSelectOption value="general">一般</NativeSelectOption>
              <NativeSelectOption value="qna">問答</NativeSelectOption>
              <NativeSelectOption value="ideas">提案</NativeSelectOption>
              {data.canModerate && (
                <NativeSelectOption value="announcements">公告</NativeSelectOption>
              )}
            </NativeSelect>
            <Input
              name="title"
              required
              maxLength={200}
              placeholder="發起新討論標題（獨立編號 #1, #2…）"
              className="min-w-44 flex-1"
            />
          </div>
          <Textarea name="body" rows={2} placeholder="討論內容（選填，支援 Markdown）" />
          <div className="flex items-center justify-end gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              送出討論
            </Button>
          </div>
        </form>
      )}

      {create.isSuccess && <p role="status">已發起討論 #{create.data.number}</p>}
      {create.isError && <p role="alert">發起討論失敗，請確認分類權限與標題。</p>}
      {visible.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {visible.map((item) => (
            <Link
              key={item.id}
              to="/$owner/$repo/discussions/$number"
              params={{ owner, repo, number: String(item.number) }}
              className="flex min-h-14 items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
            >
              <Icon
                name={categoryIcon[item.category] ?? 'message-square'}
                className="mt-0.5 size-4 text-muted-foreground"
              />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate">
                    {categoryLabel[item.category]} · {item.authorLabel}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatRelativeAge(item.createdAt)}</span>
                </div>
                <p className="text-sm font-medium leading-snug text-foreground">
                  {item.title}{' '}
                  <span className="font-mono font-normal text-muted-foreground tabular-nums">
                    #{item.number}
                  </span>
                </p>
                {(item.answered || item.locked) && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                    {item.answered && <span className="text-emerald-400">已採納解答</span>}
                    {item.locked && <span className="text-amber-400">已鎖定</span>}
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">目前沒有符合條件的討論。</p>
      )}
    </div>
  )
}
