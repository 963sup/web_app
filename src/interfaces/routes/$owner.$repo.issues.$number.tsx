import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'

type IssueDetailView = {
  issue: {
    id: string
    number: number
    title: string
    body: string
    state: 'open' | 'closed'
    stateReason: string | null
    labels: Array<string>
    author: string
    authorLabel: string
    createdAt: number
  }
  comments: Array<{
    id: string
    author: string
    authorLabel: string
    body: string
    createdAt: number
  }>
  canWrite: boolean
  canComment: boolean
}

export const Route = createFileRoute('/$owner/$repo/issues/$number')({ component: IssueDetailPage })

function IssueDetailPage() {
  const { owner, repo, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<IssueDetailView>(
    `issue:${owner}:${repo}:${number}`,
    () => callWorkspace<IssueDetailView>({ op: 'issue', owner, repo, action: 'view', number }),
  )
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')

  async function act(payload: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace({ op: 'issue', owner, repo, number, ...payload })
      setEditing(false)
      reload()
    } catch {
      setNote('操作失敗，請確認內容與存取權限。')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '找不到此議題。'}
      </p>
    )

  const current = data.issue
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 className="text-2xl font-bold">
            <span className="font-mono text-slate-400">#{current.number}</span> {current.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span
              className={
                current.state === 'open'
                  ? 'rounded bg-emerald-900/60 px-2 py-0.5 text-emerald-300'
                  : 'rounded bg-slate-800 px-2 py-0.5 text-slate-300'
              }
            >
              {current.state}
              {current.stateReason ? ` (${current.stateReason})` : ''}
            </span>
            <span>{current.authorLabel}</span>
            {current.labels.map((label) => (
              <span key={label} className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {label}
              </span>
            ))}
            <Link
              to="/$owner/$repo/issues"
              params={{ owner, repo }}
              className="text-sky-300 hover:underline"
            >
              ← 返回議題列表
            </Link>
          </div>
        </div>
        {data.canWrite && (
          <div className="flex gap-2">
            <button
              disabled={busy}
              onClick={() => setEditing((v) => !v)}
              className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm hover:bg-slate-800"
            >
              {editing ? '取消編輯' : '編輯'}
            </button>
            <button
              disabled={busy}
              onClick={() =>
                void act({
                  action: 'state',
                  state: current.state === 'open' ? 'closed' : 'open',
                  reason: current.state === 'open' ? 'completed' : 'reopened',
                })
              }
              className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm hover:bg-slate-800"
            >
              {current.state === 'open' ? '關閉議題' : '重新開啟'}
            </button>
          </div>
        )}
      </div>

      {editing && data.canWrite ? (
        <form
          className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            void act({
              action: 'edit',
              title: formValue(form, 'title'),
              body: formValue(form, 'body'),
              labels: formValue(form, 'labels'),
            })
          }}
        >
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={current.title}
            className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <textarea
            name="body"
            rows={4}
            defaultValue={current.body}
            className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <input
              name="labels"
              defaultValue={current.labels.join(', ')}
              placeholder="標籤（以逗號分隔）"
              className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            />
            <button
              disabled={busy}
              className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
            >
              儲存變更
            </button>
          </div>
        </form>
      ) : (
        <article className="whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm text-slate-200">
          {current.body || '（無內容說明）'}
        </article>
      )}

      {note && <p className="text-sm text-amber-300">{note}</p>}

      <section className="grid gap-3">
        <h3 className="text-sm font-semibold text-slate-300">討論 ({data.comments.length})</h3>
        {data.comments.map((c) => (
          <div
            key={c.id}
            className="grid gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-sm"
          >
            <div className="text-xs text-slate-400">
              {c.authorLabel} · {new Date(c.createdAt).toLocaleString('zh-TW')}
            </div>
            <p className="whitespace-pre-wrap text-slate-200">{c.body}</p>
          </div>
        ))}
        {data.canComment && (
          <form
            className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              void act({ action: 'comment', body: formValue(form, 'body') })
              form.reset()
            }}
          >
            <textarea
              name="body"
              required
              rows={3}
              placeholder="新增留言…"
              className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <div>
              <button
                disabled={busy}
                className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
              >
                送出留言
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}
