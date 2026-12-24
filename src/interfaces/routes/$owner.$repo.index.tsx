import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'

type RepoDetail = {
  ownerHandle: string
  ownerKind: 'personal' | 'organization'
  name: string
  description: string
  permission: 'read' | 'write' | 'admin'
  visibility: 'internal' | 'private'
  affiliated: boolean
  grants: Array<{ type: string; target: string; label: string; level: string }>
  canWrite: boolean
  canAdmin: boolean
}

export const Route = createFileRoute('/$owner/$repo/')({ component: RepoIndexPage })

function RepoIndexPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<RepoDetail>(
    'repo:' + owner + ':' + repo,
    () => callWorkspace<RepoDetail>({ op: 'repo', owner, repo }),
  )
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function act(payload: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace({ op: 'repoAction', owner, repo, ...payload })
      reload()
    } catch {
      setNote('操作失敗，請確認對象 @handle 或權限設定。')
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
        {error || '無法載入儲存庫。'}
      </p>
    )

  return (
    <div className="grid gap-4">
      <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            權限：{data.permission} · 可見度：{data.visibility}
          </span>
          {data.canAdmin && data.ownerKind === 'organization' && data.affiliated && (
            <button
              disabled={busy}
              onClick={() =>
                void act({
                  action: 'visibility',
                  target: data.visibility === 'internal' ? 'private' : 'internal',
                })
              }
              className="rounded border border-slate-700 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
            >
              切換為 {data.visibility === 'internal' ? 'private' : 'internal'}
            </button>
          )}
        </div>
        <p className="text-sm text-slate-200">{data.description || '尚無簡介。'}</p>
        {data.canWrite && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void act({ action: 'edit', description: formValue(e.currentTarget, 'description') })
            }}
          >
            <input
              name="description"
              defaultValue={data.description}
              placeholder="更新儲存庫簡介"
              className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            />
            <button
              disabled={busy}
              className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
            >
              儲存
            </button>
          </form>
        )}
      </section>

      {note && <p className="text-sm text-amber-300">{note}</p>}

      {data.canAdmin && (
        <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="font-semibold">協作權限授權</h2>
          <div className="grid gap-2 text-sm">
            {data.grants.map((g) => (
              <div
                key={g.type + ':' + g.target}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2"
              >
                <span>
                  {g.type} · {g.label} ({g.level})
                </span>
                <button
                  disabled={busy}
                  onClick={() =>
                    void act({
                      action:
                        g.type === 'team'
                          ? 'unteam'
                          : g.type === 'enterprise'
                            ? 'unenterprise'
                            : 'revoke',
                      target: g.target,
                    })
                  }
                  className="text-xs text-rose-300 hover:underline"
                >
                  移除
                </button>
              </div>
            ))}
            {!data.grants.length && <p className="text-sm text-slate-500">尚無額外授權。</p>}
          </div>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              void act({
                action: formValue(form, 'grantType'),
                target: formValue(form, 'target'),
                level: formValue(form, 'level'),
              })
              form.reset()
            }}
          >
            <select
              name="grantType"
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm"
            >
              <option value="grant">個人（@handle 或 UUID）</option>
              {data.ownerKind === 'organization' && <option value="team">組織團隊</option>}
              {data.affiliated && <option value="enterpriseTeam">企業團隊</option>}
            </select>
            <input
              name="target"
              required
              placeholder="@handle / UUID / 團隊 slug"
              className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            />
            <select
              name="level"
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm"
            >
              <option value="read">read</option>
              <option value="write">write</option>
            </select>
            <button
              disabled={busy}
              className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
            >
              授權
            </button>
          </form>
        </section>
      )}
    </div>
  )
}
