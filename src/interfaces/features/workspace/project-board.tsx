import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from './api'
import { useWorkspace } from './hooks/use-workspace'
import { Shell } from './shell'

type ProjectFieldView = {
  id: string
  name: string
  kind: 'text' | 'number' | 'date' | 'single_select' | 'iteration'
  options: Array<{ id: string; name: string }>
  iterations: Array<{ id: string; title: string; startDate: number; durationDays: number }>
}

type ProjectView = {
  project: { id: string; number: number; title: string; description: string; closed: boolean }
  canWrite: boolean
  fields: Array<ProjectFieldView>
  items: Array<{
    id: string
    kind: 'draft' | 'issue'
    title: string
    status: 'todo' | 'in_progress' | 'done'
    fieldValues: Record<string, string | number>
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

function formatFieldDisplay(field: ProjectFieldView, value: string | number | undefined): string {
  if (value === undefined) return '—'
  if (field.kind === 'single_select') {
    return field.options.find((o) => o.id === value)?.name ?? '—'
  }
  if (field.kind === 'iteration') {
    return field.iterations.find((c) => c.id === value)?.title ?? '—'
  }
  if (field.kind === 'date' && typeof value === 'number') {
    return new Date(value).toISOString().slice(0, 10)
  }
  return String(value)
}

export function ProjectBoard({ owner, number }: { owner: string; number: string }) {
  const { data, loading, error, reload } = useWorkspace<ProjectView>(
    'project:' + owner + ':' + number,
    () => callWorkspace<ProjectView>({ op: 'project', owner, action: 'view', number }),
  )
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function mutate(payload: Record<string, unknown>, op = 'project') {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace({ op, owner, number, ...payload })
      reload()
    } catch {
      setNote('操作失敗，請確認格式、週期不重疊與存取權限。')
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
            <div className="flex items-center gap-2">
              <div className="flex rounded border border-slate-700 text-xs">
                <button
                  onClick={() => setViewMode('board')}
                  className={
                    viewMode === 'board'
                      ? 'bg-slate-700 px-2.5 py-1 text-white'
                      : 'px-2.5 py-1 text-slate-400 hover:text-white'
                  }
                >
                  看板
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={
                    viewMode === 'table'
                      ? 'bg-slate-700 px-2.5 py-1 text-white'
                      : 'px-2.5 py-1 text-slate-400 hover:text-white'
                  }
                >
                  表格
                </button>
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

          {/* Phase 2: Compact Custom Fields & Iterations management */}
          {data.canWrite && (
            <details className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-slate-300">
                自訂欄位與週期 ({data.fields.length})
              </summary>
              <div className="mt-3 grid gap-3">
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const form = e.currentTarget
                    const rawOptions = formValue(form, 'options')
                    void mutate(
                      {
                        action: 'create',
                        name: formValue(form, 'name'),
                        fieldKind: formValue(form, 'fieldKind'),
                        options: rawOptions
                          ? rawOptions
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                          : undefined,
                      },
                      'projectField',
                    )
                    form.reset()
                  }}
                >
                  <input
                    name="name"
                    required
                    maxLength={60}
                    placeholder="欄位名稱（如 優先級 / 稽核週期）"
                    className="min-w-36 flex-1 rounded border border-slate-700 bg-slate-950 px-2.5 py-1"
                  />
                  <select
                    name="fieldKind"
                    defaultValue="single_select"
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1"
                  >
                    <option value="single_select">單選</option>
                    <option value="iteration">週期 (Iteration)</option>
                    <option value="text">文字</option>
                    <option value="number">數字</option>
                    <option value="date">日期</option>
                  </select>
                  <input
                    name="options"
                    placeholder="單選初始選項（逗號分隔）"
                    className="min-w-36 flex-1 rounded border border-slate-700 bg-slate-950 px-2.5 py-1"
                  />
                  <button
                    disabled={busy}
                    className="rounded bg-slate-700 px-2.5 py-1 text-white hover:bg-slate-600"
                  >
                    新增欄位
                  </button>
                </form>

                {data.fields.map((field) => (
                  <div
                    key={field.id}
                    className="grid gap-1.5 rounded border border-slate-800 bg-slate-950/60 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-200">
                        {field.name}{' '}
                        <span className="font-normal text-slate-500">({field.kind})</span>
                      </span>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void mutate({ action: 'delete', fieldId: field.id }, 'projectField')
                        }
                        className="text-rose-300 hover:underline"
                      >
                        刪除
                      </button>
                    </div>
                    {field.kind === 'iteration' && (
                      <form
                        className="flex flex-wrap gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault()
                          const form = e.currentTarget
                          void mutate(
                            {
                              action: 'addIteration',
                              fieldId: field.id,
                              iterationTitle: formValue(form, 'iterationTitle'),
                              startDate: Date.parse(formValue(form, 'startDate')),
                              durationDays: Number(formValue(form, 'durationDays')),
                            },
                            'projectField',
                          )
                          form.reset()
                        }}
                      >
                        <input
                          name="iterationTitle"
                          required
                          placeholder="週期名稱（如 Sprint 1）"
                          className="min-w-28 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1"
                        />
                        <input
                          name="startDate"
                          type="date"
                          required
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
                        />
                        <input
                          name="durationDays"
                          type="number"
                          min={1}
                          max={365}
                          defaultValue={14}
                          required
                          className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1"
                        />
                        <button
                          disabled={busy}
                          className="rounded bg-slate-700 px-2 py-1 text-white hover:bg-slate-600"
                        >
                          新增週期
                        </button>
                      </form>
                    )}
                    {field.kind === 'single_select' && (
                      <form
                        className="flex gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault()
                          const form = e.currentTarget
                          void mutate(
                            {
                              action: 'addOption',
                              fieldId: field.id,
                              optionName: formValue(form, 'optionName'),
                            },
                            'projectField',
                          )
                          form.reset()
                        }}
                      >
                        <input
                          name="optionName"
                          required
                          placeholder="新增選項"
                          className="min-w-28 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1"
                        />
                        <button
                          disabled={busy}
                          className="rounded bg-slate-700 px-2 py-1 text-white hover:bg-slate-600"
                        >
                          加入選項
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            </details>
          )}

          {note && <p className="text-sm text-amber-300">{note}</p>}

          {viewMode === 'board' ? (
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
                            {item.issueRef.ownerHandle}/{item.issueRef.repo}#{item.issueRef.number}{' '}
                            · {item.title}
                          </Link>
                        ) : (
                          <span className={item.redacted ? 'italic text-slate-500' : 'font-medium'}>
                            {item.title}
                          </span>
                        )}
                        {!item.redacted && data.fields.length > 0 && (
                          <div className="flex flex-wrap gap-1 text-xs text-slate-400">
                            {data.fields.map((field) => {
                              if (!Object.hasOwn(item.fieldValues, field.id)) return null
                              return (
                                <span key={field.id} className="rounded bg-slate-800 px-1.5 py-0.5">
                                  {field.name}:{' '}
                                  {formatFieldDisplay(field, item.fieldValues[field.id])}
                                </span>
                              )
                            })}
                          </div>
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
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">項目</th>
                    <th className="px-3 py-2">狀態</th>
                    {data.fields.map((f) => (
                      <th key={f.id} className="px-3 py-2">
                        {f.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2 font-medium">
                        {item.redacted ? (
                          <span className="italic text-slate-500">{item.title}</span>
                        ) : (
                          item.title
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-300">{item.status}</td>
                      {data.fields.map((field) => (
                        <td key={field.id} className="px-3 py-2">
                          {item.redacted ? (
                            <span className="text-slate-600">—</span>
                          ) : data.canWrite &&
                            (field.kind === 'single_select' || field.kind === 'iteration') ? (
                            <select
                              disabled={busy}
                              value={String(item.fieldValues[field.id] ?? '')}
                              onChange={(e) =>
                                void mutate({
                                  action: 'setItemField',
                                  itemId: item.id,
                                  fieldId: field.id,
                                  value: e.target.value || null,
                                })
                              }
                              className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                            >
                              <option value="">—</option>
                              {field.kind === 'single_select'
                                ? field.options.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.name}
                                    </option>
                                  ))
                                : field.iterations.map((cy) => (
                                    <option key={cy.id} value={cy.id}>
                                      {cy.title}
                                    </option>
                                  ))}
                            </select>
                          ) : (
                            <span className="text-slate-300">
                              {formatFieldDisplay(field, item.fieldValues[field.id])}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Shell>
  )
}
