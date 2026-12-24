import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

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
  qna: '問答 Q&A',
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
  const [filter, setFilter] = useState<'all' | 'general' | 'qna' | 'ideas' | 'announcements'>('all')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const visible = data.items.filter((item) => filter === 'all' || item.category === filter)

  return (
    <div className="grid gap-4">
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
            setNote(`已發起討論 #${res.number}`)
          } catch {
            setNote('發起討論失敗，請確認分類權限與標題。')
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            name="category"
            defaultValue="general"
            className="rounded border border-border bg-background px-2.5 py-1.5 text-sm"
          >
            <NativeSelectOption value="general">一般</NativeSelectOption>
            <NativeSelectOption value="qna">問答 Q&A</NativeSelectOption>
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
            className="min-w-44 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
        </div>
        <Textarea
          name="body"
          rows={2}
          placeholder="討論內容（選填）"
          className="rounded border border-border bg-background px-3 py-1.5 text-sm"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-amber-300">{note}</span>
          <Button
            type="submit"
            disabled={busy}
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
          >
            發起討論
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap gap-2 text-xs">
        {(['all', 'general', 'qna', 'ideas', 'announcements'] as const).map((tab) => (
          <Button
            type="button"
            key={tab}
            onClick={() => setFilter(tab)}
            className={
              filter === tab
                ? 'rounded bg-secondary px-3 py-1 font-medium text-foreground'
                : 'rounded border border-border px-3 py-1 text-muted-foreground hover:text-foreground'
            }
          >
            {categoryLabel[tab]}
          </Button>
        ))}
      </div>

      <div className="grid gap-2">
        {visible.map((item) => (
          <Link
            key={item.id}
            to="/$owner/$repo/discussions/$number"
            params={{ owner, repo, number: String(item.number) }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 hover:border-input"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">#{item.number}</span>
              <span className="rounded bg-muted px-2 py-0.5 text-xs text-foreground">
                {categoryLabel[item.category]}
              </span>
              <span className="font-medium text-foreground">{item.title}</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {item.answered && <span className="text-emerald-400">已採納解答</span>}
              {item.locked && <span className="text-amber-400">已鎖定</span>}
            </div>
          </Link>
        ))}
        {!visible.length && (
          <p className="text-sm text-muted-foreground">目前沒有符合條件的討論。</p>
        )}
      </div>
    </div>
  )
}
