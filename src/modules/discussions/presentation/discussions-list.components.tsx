import { useMutation } from '@tanstack/react-query'
import type { DiscussionListView } from '../application/discussions-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import type { IconName } from '@/interfaces/shadcn/icon'
import { RequiredText, formValue, submitForm } from '@/interfaces/shadcn/input'
import {
  NativeSelect,
  NativeSelectOption,
  SelectFilter,
  selectOption,
} from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { ListTools } from '@/interfaces/shadcn/result-group'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { useHotkey } from '@tanstack/react-hotkeys'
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
  const input = useRef<HTMLInputElement>(null)
  useHotkey('/', (event) => {
    event.preventDefault()
    input.current?.focus()
  })
  const [creating, setCreating] = useState(compose && data.canCreate)
  const [debouncedSearch] = useDebouncedValue(filters.q ?? '', { wait: 200 })
  const { filter = 'all', authorFilter = '', unansweredOnly = false } = filters
  const create = useMutation({ mutationFn: onCreate, onSuccess: () => setCreating(false) })
  const busy = create.isPending
  const authorOptions = [...new Set(data.items.map((item) => item.authorLabel))].sort()

  const normalizedQuery = filters.q ? debouncedSearch.trim().toLowerCase() : ''
  const visible = data.items.filter((item) => {
    if (filter !== 'all' && item.category !== filter) return false
    if (authorFilter && item.authorLabel !== authorFilter) return false
    if (unansweredOnly && item.answered) return false
    return [item.title, '#' + item.number, item.authorLabel, categoryLabel[item.category]].some(
      (text) => text.toLowerCase().includes(normalizedQuery),
    )
  })

  return (
    <div className="grid min-w-0 gap-3">
      <ListTools
        input={input}
        count={visible.length}
        query={filters.q}
        search={(q) => setFilters({ ...filters, q: q || undefined })}
        busy={busy}
        toggle={data.canCreate ? () => setCreating(!creating) : undefined}
        title="討論"
        action={creating ? '取消發起' : '發起討論'}
        reset={
          filters.q || filter !== 'all' || authorFilter || unansweredOnly
            ? () => setFilters({})
            : undefined
        }
      >
        <NativeSelect
          aria-label="分類篩選"
          value={filter}
          onChange={(e) => setFilters({ ...filters, filter: e.target.value })}
        >
          {(['all', 'general', 'qna', 'ideas', 'announcements'] as const).map((tab) =>
            selectOption(tab, tab === 'all' ? '分類：全部' : categoryLabel[tab]),
          )}
        </NativeSelect>
        <SelectFilter
          label="建立者"
          options={authorOptions}
          value={authorFilter}
          onChange={(value) => setFilters({ ...filters, authorFilter: value })}
        />
        <Button
          size="sm"
          aria-pressed={unansweredOnly}
          variant={unansweredOnly ? 'secondary' : 'outline'}
          className="h-10"
          onClick={() => setFilters({ ...filters, unansweredOnly: !unansweredOnly })}
        >
          未回答
        </Button>
      </ListTools>

      {creating && data.canCreate && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={submitForm((form) => {
            create.mutate({
              category: formValue(form, 'category'),
              title: formValue(form, 'title'),
              body: formValue(form, 'body'),
            })
          })}
        >
          {compose && (
            <p className="text-sm wrap-anywhere">
              將發佈至 {owner}/{repo} 的討論區，所有能讀取此儲存庫的人都能看到。請勿填寫機密資料。
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <NativeSelect aria-label="討論分類" name="category" defaultValue="general">
              <NativeSelectOption value="general">一般</NativeSelectOption>
              <NativeSelectOption value="qna">問答</NativeSelectOption>
              <NativeSelectOption value="ideas">提案</NativeSelectOption>
              {data.canModerate && (
                <NativeSelectOption value="announcements">公告</NativeSelectOption>
              )}
            </NativeSelect>
            <RequiredText
              label="討論標題"
              placeholder="發起新討論標題"
              className="min-w-44 flex-1"
            />
          </div>
          <Textarea
            aria-label="內容"
            name="body"
            rows={2}
            placeholder="討論內容（選填，支援 Markdown）"
          />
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
                <p className="text-sm font-medium leading-snug wrap-anywhere">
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
