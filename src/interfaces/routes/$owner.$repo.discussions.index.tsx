import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'

type DiscussionListView = {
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

export const Route = createFileRoute('/$owner/$repo/discussions/')({
  component: DiscussionsListPage,
})

function DiscussionsListPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<DiscussionListView>(
    'discussions:' + owner + ':' + repo,
    () => callWorkspace<DiscussionListView>({ op: 'discussion', owner, repo, action: 'list' }),
  )
  const [filter, setFilter] = useState<'all' | 'general' | 'qna' | 'ideas' | 'announcements'>('all')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '無法載入討論清單。'}
      </p>
    )

  const visible = data.items.filter((item) => filter === 'all' || item.category === filter)

  return (
    <div className="grid gap-4">
      <form
        className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          setBusy(true)
          setNote('')
          try {
            const res = await callWorkspace<{ number: number }>({
              op: 'discussion',
              owner,
              repo,
              action: 'create',
              category: formValue(form, 'category'),
              title: formValue(form, 'title'),
              body: formValue(form, 'body'),
            })
            form.reset()
            setNote(`已發起討論 #${res.number}`)
            reload()
          } catch {
            setNote('發起討論失敗，請確認分類權限與標題。')
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="flex flex-wrap gap-2">
          <select
            name="category"
            defaultValue="general"
            className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm"
          >
            <option value="general">一般</option>
            <option value="qna">問答 Q&A</option>
            <option value="ideas">提案</option>
            {data.canModerate && <option value="announcements">公告</option>}
          </select>
          <input
            name="title"
            required
            maxLength={200}
            placeholder="發起新討論標題（獨立編號 #1, #2…）"
            className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
        </div>
        <textarea
          name="body"
          rows={2}
          placeholder="討論內容（選填）"
          className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-amber-300">{note}</span>
          <button
            disabled={busy}
            className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
          >
            發起討論
          </button>
        </div>
      </form>

      <div className="flex flex-wrap gap-2 text-xs">
        {(['all', 'general', 'qna', 'ideas', 'announcements'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={
              filter === tab
                ? 'rounded bg-slate-700 px-3 py-1 font-medium text-white'
                : 'rounded border border-slate-800 px-3 py-1 text-slate-400 hover:text-white'
            }
          >
            {categoryLabel[tab]}
          </button>
        ))}
      </div>

      <div className="grid gap-2">
        {visible.map((item) => (
          <Link
            key={item.id}
            to="/$owner/$repo/discussions/$number"
            params={{ owner, repo, number: String(item.number) }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 hover:border-slate-600"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-400">#{item.number}</span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                {categoryLabel[item.category]}
              </span>
              <span className="font-medium text-white">{item.title}</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {item.answered && <span className="text-emerald-400">已採納解答</span>}
              {item.locked && <span className="text-amber-400">已鎖定</span>}
            </div>
          </Link>
        ))}
        {!visible.length && <p className="text-sm text-slate-500">目前沒有符合條件的討論。</p>}
      </div>
    </div>
  )
}
