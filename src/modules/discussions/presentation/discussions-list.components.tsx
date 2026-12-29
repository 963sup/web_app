import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { useHotkey } from '@tanstack/react-hotkeys'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'

export type DiscussionListView = {
  repositoryId: string
  canModerate: boolean
  items: Array<{
    id: string
    number: number
    category: 'general' | 'qna' | 'ideas' | 'announcements'
    title: string
    locked: boolean
    answered: boolean
    createdAt: number
  }>
}

const categoryLabel: Record<string, string> = {
  all: '全部',
  general: '一般',
  qna: '問答',
  ideas: '提案',
  announcements: '公告',
}

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function DiscussionsList({
  owner,
  repo,
  data,
  onCreate,
}: {
  owner: string
  repo: string
  data: DiscussionListView
  onCreate: (payload: {
    category: string
    title: string
    body: string
  }) => Promise<{ number: number }>
}) {
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState<'all' | 'general' | 'qna' | 'ideas' | 'announcements'>('all')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch] = useDebouncedValue(searchInput, { wait: 200 })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  useHotkey('/', (event) => {
    event.preventDefault()
    searchRef.current?.focus()
  })

  const normalizedQuery = debouncedSearch.trim().toLowerCase()
  const visible = data.items.filter((item) => {
    if (filter !== 'all' && item.category !== filter) return false
    if (!normalizedQuery) return true
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      `#${item.number}`.includes(normalizedQuery) ||
      categoryLabel[item.category].toLowerCase().includes(normalizedQuery)
    )
  })

  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          variant={creating ? 'outline' : 'default'}
          onClick={() => setCreating((value) => !value)}
        >
          {creating ? '取消發起' : '發起討論'}
        </Button>
      </div>

      {creating && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            setBusy(true)
            setNote('')
            try {
              const res = await onCreate({
                category: formValue(form, 'category'),
                title: formValue(form, 'title'),
                body: formValue(form, 'body'),
              })
              form.reset()
              setCreating(false)
              setNote(`已發起討論 #${res.number}`)
            } catch {
              setNote('發起討論失敗，請確認分類權限與標題。')
            } finally {
              setBusy(false)
            }
          }}
        >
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

      {note && (
        <p role="status" className="text-xs text-muted-foreground">
          {note}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-muted/60 p-1">
          {(['all', 'general', 'qna', 'ideas', 'announcements'] as const).map((tab) => (
            <Button
              type="button"
              size="sm"
              variant={filter === tab ? 'default' : 'ghost'}
              key={tab}
              className="h-7 shrink-0 whitespace-nowrap"
              onClick={() => setFilter(tab)}
            >
              {categoryLabel[tab]}
            </Button>
          ))}
        </div>
        <Input
          ref={searchRef}
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="搜尋討論標題或 #編號（按 /）"
          aria-label="搜尋討論"
          className="h-9 w-full max-w-xs text-xs"
        />
      </div>

      {visible.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {visible.map((item) => (
            <Link
              key={item.id}
              to="/$owner/$repo/discussions/$number"
              params={{ owner, repo, number: String(item.number) }}
              className="flex min-h-14 items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
            >
              <div className="grid min-w-0 gap-0.5">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    #{item.number}
                  </span>
                  <span className="font-medium text-foreground">{item.title}</span>
                </div>
                <p className="text-xs text-muted-foreground">{categoryLabel[item.category]}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs whitespace-nowrap">
                {item.answered && <span className="text-emerald-400">已採納解答</span>}
                {item.locked && <span className="text-amber-400">已鎖定</span>}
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
