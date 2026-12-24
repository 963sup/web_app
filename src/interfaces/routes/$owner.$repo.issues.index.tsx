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
    assignees: Array<string>
    milestoneNumber: number | null
    milestoneTitle: string | null
    createdAt: number
  }>
}

type MilestoneListView = {
  canWrite: boolean
  milestones: Array<{
    number: number
    title: string
    description: string
    dueOn: number | null
    state: 'open' | 'closed'
  }>
}

export const Route = createFileRoute('/$owner/$repo/issues/')({ component: IssuesListPage })

function IssuesListPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<IssueListView>(
    'issues:' + owner + ':' + repo,
    () => callWorkspace<IssueListView>({ op: 'issue', owner, repo, action: 'list' }),
  )
  const milestones = useWorkspace<MilestoneListView>('milestones:' + owner + ':' + repo, () =>
    callWorkspace<MilestoneListView>({ op: 'milestone', owner, repo, action: 'list' }),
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
  const openMilestones = (milestones.data?.milestones ?? []).filter((m) => m.state === 'open')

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
              const rawMilestone = formValue(form, 'milestoneNumber')
              const res = await callWorkspace<{ number: number }>({
                op: 'issue',
                owner,
                repo,
                action: 'create',
                title: formValue(form, 'title'),
                body: formValue(form, 'body'),
                labels: formValue(form, 'labels'),
                milestoneNumber: rawMilestone ? Number(rawMilestone) : null,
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
            placeholder="詳細說明（選填，支援 @handle 提及）"
            className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <input
              name="labels"
              placeholder="標籤（以逗號分隔，如 bug, governance）"
              className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            />
            {openMilestones.length > 0 && (
              <select
                name="milestoneNumber"
                defaultValue=""
                className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm"
              >
                <option value="">無里程碑</option>
                {openMilestones.map((m) => (
                  <option key={m.number} value={m.number}>
                    #{m.number} {m.title}
                  </option>
                ))}
              </select>
            )}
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

      <details className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
        <summary className="cursor-pointer font-medium text-slate-300">
          里程碑 ({milestones.data?.milestones.length ?? 0})
        </summary>
        <div className="mt-3 grid gap-2">
          {data.canWrite && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                setBusy(true)
                setNote('')
                try {
                  const dueRaw = formValue(form, 'dueOn')
                  await callWorkspace({
                    op: 'milestone',
                    owner,
                    repo,
                    action: 'create',
                    title: formValue(form, 'title'),
                    dueOn: dueRaw ? Date.parse(dueRaw) : null,
                  })
                  form.reset()
                  milestones.reload()
                } catch {
                  setNote('建立里程碑失敗。')
                } finally {
                  setBusy(false)
                }
              }}
            >
              <input
                name="title"
                required
                maxLength={120}
                placeholder="新里程碑標題（如 Q2 稽核）"
                className="min-w-40 flex-1 rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs"
              />
              <input
                name="dueOn"
                type="date"
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
              />
              <button
                disabled={busy}
                className="rounded bg-slate-700 px-2.5 py-1 text-xs text-white hover:bg-slate-600"
              >
                新增里程碑
              </button>
            </form>
          )}
          {(milestones.data?.milestones ?? []).map((m) => (
            <div
              key={m.number}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-slate-950/60 px-3 py-2"
            >
              <span>
                <span className="font-mono text-slate-400">#{m.number}</span> {m.title}
                {m.dueOn ? ` · 截止 ${new Date(m.dueOn).toISOString().slice(0, 10)}` : ''}
              </span>
              {data.canWrite && (
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await callWorkspace({
                        op: 'milestone',
                        owner,
                        repo,
                        action: 'state',
                        number: m.number,
                        state: m.state === 'open' ? 'closed' : 'open',
                      })
                      milestones.reload()
                    } finally {
                      setBusy(false)
                    }
                  }}
                  className="rounded border border-slate-700 px-2 py-0.5 text-slate-300 hover:bg-slate-800"
                >
                  {m.state === 'open' ? '關閉' : '重開'}
                </button>
              )}
            </div>
          ))}
        </div>
      </details>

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
              {item.milestoneTitle && (
                <span className="rounded border border-sky-800 bg-sky-950/60 px-2 py-0.5 text-xs text-sky-300">
                  {item.milestoneTitle}
                </span>
              )}
              {item.assignees.length > 0 && (
                <span className="text-xs text-slate-400">指派 {item.assignees.length} 人</span>
              )}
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
