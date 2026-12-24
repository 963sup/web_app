import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'

type IssueListView = {
  repositoryId: string
  canWrite: boolean
  items: Array<{
    id: string
    number: number
    title: string
    state: 'open' | 'closed'
    labels: Array<string>
    createdAt: number
  }>
}

export const Route = createFileRoute('/$owner/$repo/issues/')({ component: IssuesListPage })

function IssuesListPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<IssueListView>(
    'issues:' + owner + ':' + repo,
    () => callWorkspace<IssueListView>({ op: 'issue', owner, repo, action: 'list' }),
  )
  const [filter, setFilter] = useState<'all' | 'open' | 'closed'>('open')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '無法載入議題清單。'}
      </p>
    )

  const visible = data.items.filter((item) => filter === 'all' || item.state === filter)

  return (
    <div className="grid gap-4">
      {data.canWrite && (
        <form
          className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            setBusy(true)
            setNote('')
            try {
              const res = await callWorkspace<{ number: number }>({
                op: 'issue',
                owner,
                repo,
                action: 'create',
                title: formValue(form, 'title'),
                body: formValue(form, 'body'),
                labels: formValue(form, 'labels'),
              })
              form.reset()
              setNote(`已建立 #${res.number}`)
              reload()
            } catch {
              setNote('建立議題失敗，請檢查標題與權限。')
            } finally {
              setBusy(false)
            }
          }}
        >
          <input
            name="title"
            required
            maxLength={200}
            placeholder="新增議題標題（自動編號 #1, #2…）"
            className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <textarea
            name="body"
            rows={2}
            placeholder="詳細說明（選填）"
            className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <input
              name="labels"
              placeholder="標籤（以逗號分隔，如 bug, governance）"
              className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            />
            <button
              disabled={busy}
              className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
            >
              建立議題
            </button>
          </div>
          {note && <p className="text-xs text-amber-300">{note}</p>}
        </form>
      )}

      <div className="flex gap-2 text-xs">
        {(['open', 'closed', 'all'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={
              filter === tab
                ? 'rounded bg-slate-700 px-3 py-1 font-medium text-white'
                : 'rounded border border-slate-800 px-3 py-1 text-slate-400 hover:text-white'
            }
          >
            {tab === 'open' ? '開啟中' : tab === 'closed' ? '已關閉' : '全部'}
          </button>
        ))}
      </div>

      <div className="grid gap-2">
        {visible.map((item) => (
          <Link
            key={item.id}
            to="/$owner/$repo/issues/$number"
            params={{ owner, repo, number: String(item.number) }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 hover:border-slate-600"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-400">#{item.number}</span>
              <span className="font-medium text-white">{item.title}</span>
              {item.labels.map((label) => (
                <span
                  key={label}
                  className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300"
                >
                  {label}
                </span>
              ))}
            </div>
            <span
              className={
                item.state === 'open' ? 'text-xs text-emerald-400' : 'text-xs text-slate-500'
              }
            >
              {item.state}
            </span>
          </Link>
        ))}
        {!visible.length && <p className="text-sm text-slate-500">目前沒有符合條件的議題。</p>}
      </div>
    </div>
  )
}
