import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from './api'
import { useWorkspace } from './hooks/use-workspace'
import { Shell } from './shell'

type ProjectView = {
  project: { id: string; number: number; title: string; description: string; closed: boolean }
  canWrite: boolean
  items: Array<{
    id: string
    kind: 'draft' | 'issue'
    title: string
    status: 'todo' | 'in_progress' | 'done'
    redacted: boolean
    issueState: 'open' | 'closed' | null
    issueRef: { ownerHandle: string; repo: string; number: number } | null
  }>
}

const columns = [
  { key: 'todo', label: '待辦 Todo' },
  { key: 'in_progress', label: '進行中 In Progress' },
  { key: 'done', label: '完成 Done' },
] as const

export function ProjectBoard({ owner, number }: { owner: string; number: string }) {
  const { data, loading, error, reload } = useWorkspace<ProjectView>(
    'project:' + owner + ':' + number,
    () => callWorkspace<ProjectView>({ op: 'project', owner, action: 'view', number }),
  )
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function mutate(payload: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace({ op: 'project', owner, number, ...payload })
      reload()
    } catch {
      setNote('操作失敗，請確認儲存庫議題編號與存取權限。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell
      crumbs={[{ label: owner, to: '/' + owner }, { label: 'Project #' + number }]}
      loading={loading}
      error={error}
    >
      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <span>
                  #{data.project.number} {data.project.title}
                </span>
                {data.project.closed && (
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-normal text-slate-300">
                    已關閉
                  </span>
                )}
              </h1>
              {data.project.description && (
                <p className="text-sm text-slate-400">{data.project.description}</p>
              )}
            </div>
            {data.canWrite && (
              <button
                disabled={busy}
                onClick={() =>
                  void mutate({
                    action: 'state',
                    state: data.project.closed ? 'open' : 'closed',
                  })
                }
                className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs hover:bg-slate-800"
              >
                {data.project.closed ? '重新開啟專案' : '關閉專案'}
              </button>
            )}
          </div>
          {data.canWrite && (
            <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 md:grid-cols-2">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void mutate({ action: 'addDraft', title: formValue(form, 'title') })
                  form.reset()
                }}
              >
                <input
                  name="title"
                  required
                  maxLength={120}
                  placeholder="新增草稿項目"
                  className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
                />
                <button
                  disabled={busy}
                  className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
                >
                  加入
                </button>
              </form>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  const ref = formValue(form, 'ref')
                  const match = /^([^/\s]+)\/([^#\s]+)#(\d+)$/.exec(ref)
                  if (!match) {
                    setNote('請使用格式：owner/repo#1')
                    return
                  }
                  void mutate({
                    action: 'addIssue',
                    issueOwner: match[1],
                    issueRepo: match[2],
                    issueNumber: Number(match[3]),
                  })
                  form.reset()
                }}
              >
                <input
                  name="ref"
                  required
                  placeholder="連結議題（owner/repo#1）"
                  className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
                />
                <button
                  disabled={busy}
                  className="rounded bg-slate-700 px-3 py-1.5 text-sm text-white hover:bg-slate-600"
                >
                  連結議題
                </button>
              </form>
            </div>
          )}
          {note && <p className="text-sm text-amber-300">{note}</p>}
          <div className="grid gap-4 md:grid-cols-3">
            {columns.map((col) => (
              <section
                key={col.key}
                className="grid content-start gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3"
              >
                <h2 className="text-sm font-semibold text-slate-300">{col.label}</h2>
                {data.items
                  .filter((item) => item.status === col.key)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="grid gap-2 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm"
                    >
                      {item.issueRef && !item.redacted ? (
                        <Link
                          to="/$owner/$repo/issues/$number"
                          params={{
                            owner: item.issueRef.ownerHandle,
                            repo: item.issueRef.repo,
                            number: String(item.issueRef.number),
                          }}
                          className="font-medium text-sky-300 hover:underline"
                        >
                          {item.issueRef.ownerHandle}/{item.issueRef.repo}#{item.issueRef.number} ·{' '}
                          {item.title}
                        </Link>
                      ) : (
                        <span className={item.redacted ? 'italic text-slate-500' : 'font-medium'}>
                          {item.title}
                        </span>
                      )}
                      {data.canWrite && (
                        <div className="flex flex-wrap gap-1.5 text-xs">
                          {columns
                            .filter((c) => c.key !== col.key)
                            .map((target) => (
                              <button
                                key={target.key}
                                disabled={busy}
                                onClick={() =>
                                  void mutate({
                                    action: 'moveItem',
                                    itemId: item.id,
                                    status: target.key,
                                  })
                                }
                                className="rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
                              >
                                → {target.label.split(' ')[0]}
                              </button>
                            ))}
                          <button
                            disabled={busy}
                            onClick={() => void mutate({ action: 'removeItem', itemId: item.id })}
                            className="rounded bg-slate-800 px-2 py-1 text-rose-300 hover:bg-slate-700"
                          >
                            移除
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </section>
            ))}
          </div>
        </>
      )}
    </Shell>
  )
}
