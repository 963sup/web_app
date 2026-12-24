import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

type ProjectFieldView = {
  id: string
  name: string
  kind: 'text' | 'number' | 'date' | 'single_select' | 'iteration'
  options: Array<{ id: string; name: string }>
  iterations: Array<{ id: string; title: string; startDate: number; durationDays: number }>
}

export type ProjectView = {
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

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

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

export function ProjectBoard({
  data,
  onMutate,
  repositories,
  loadIssues,
}: {
  data: ProjectView
  repositories: ReadonlyArray<{ owner: string; name: string }>
  loadIssues: (owner: string, repo: string) => Promise<Array<{ number: number; title: string }>>
  onMutate: (payload: Record<string, unknown>, op?: string) => Promise<void>
}) {
  const [adding, setAdding] = useState<'draft' | 'issue' | null>(null)
  const [external, setExternal] = useState(false)
  const [repoIndex, setRepoIndex] = useState('')
  const [issueChoices, setIssueChoices] = useState<Array<{ number: number; title: string }>>([])
  const [fieldKind, setFieldKind] = useState('single_select')
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function mutate(payload: Record<string, unknown>, op = 'project') {
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload, op)
    } catch {
      setNote('操作失敗，請確認格式、週期不重疊與存取權限。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <span>
              #{data.project.number} {data.project.title}
            </span>
            {data.project.closed && (
              <span className="rounded bg-muted px-2 py-0.5 text-xs font-normal text-foreground">
                已關閉
              </span>
            )}
          </h1>
          {data.project.description && (
            <p className="text-sm text-muted-foreground">{data.project.description}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded border border-border text-xs">
            <Button
              type="button"
              onClick={() => setViewMode('board')}
              className={
                viewMode === 'board'
                  ? 'bg-secondary px-2.5 py-1 text-foreground'
                  : 'px-2.5 py-1 text-muted-foreground hover:text-foreground'
              }
            >
              看板
            </Button>
            <Button
              type="button"
              onClick={() => setViewMode('table')}
              className={
                viewMode === 'table'
                  ? 'bg-secondary px-2.5 py-1 text-foreground'
                  : 'px-2.5 py-1 text-muted-foreground hover:text-foreground'
              }
            >
              表格
            </Button>
          </div>
          {data.canWrite && (
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                void mutate({
                  action: 'state',
                  state: data.project.closed ? 'open' : 'closed',
                })
              }
              className="rounded border border-border bg-card px-3 py-1.5 text-xs hover:bg-muted"
            >
              {data.project.closed ? '重新開啟專案' : '關閉專案'}
            </Button>
          )}
        </div>
      </div>

      {data.canWrite && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            aria-pressed={adding === 'draft'}
            onClick={() => setAdding(adding === 'draft' ? null : 'draft')}
          >
            新增草稿
          </Button>
          <Button
            type="button"
            variant="outline"
            aria-pressed={adding === 'issue'}
            onClick={() => setAdding(adding === 'issue' ? null : 'issue')}
          >
            連結既有議題
          </Button>
        </div>
      )}
      {data.canWrite && adding && (
        <div className="grid gap-3 rounded-xl border border-border bg-card p-4">
          {adding === 'draft' && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                void mutate({ action: 'addDraft', title: formValue(form, 'title') })
                form.reset()
              }}
            >
              <Input
                name="title"
                required
                maxLength={120}
                placeholder="新增草稿項目"
                className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
              />
              <Button
                type="submit"
                disabled={busy}
                className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
              >
                加入
              </Button>
            </form>
          )}
          {adding === 'issue' && (
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                if (external) {
                  const match = /^([^/\s]+)\/([^#\s]+)#(\d+)$/.exec(formValue(form, 'externalRef'))
                  if (!match) {
                    setNote('請使用 owner/repo#編號')
                    return
                  }
                  void mutate({
                    action: 'addIssue',
                    issueOwner: match[1],
                    issueRepo: match[2],
                    issueNumber: Number(match[3]),
                  })
                  return
                }
                const chosen = repoIndex ? repositories[Number(repoIndex)] : undefined
                const number = Number(formValue(form, 'issueNumber'))
                if (!chosen || !issueChoices.some((issue) => issue.number === number)) return
                void mutate({
                  action: 'addIssue',
                  issueOwner: chosen.owner,
                  issueRepo: chosen.name,
                  issueNumber: number,
                })
                form.reset()
              }}
            >
              <Button type="button" variant="ghost" onClick={() => setExternal((value) => !value)}>
                {external ? '選擇目前範圍儲存庫' : '連結其他儲存庫'}
              </Button>
              {external ? (
                <Input name="externalRef" required placeholder="owner/repo#編號" />
              ) : (
                <>
                  <NativeSelect
                    aria-label="選擇儲存庫"
                    value={repoIndex}
                    disabled={busy}
                    onChange={async (event) => {
                      const index = event.target.value
                      setRepoIndex(index)
                      setIssueChoices([])
                      if (!index) return
                      const chosen = repositories[Number(index)]
                      setBusy(true)
                      try {
                        setIssueChoices(await loadIssues(chosen.owner, chosen.name))
                      } catch {
                        setNote('無法載入議題。')
                      } finally {
                        setBusy(false)
                      }
                    }}
                    className="w-full"
                  >
                    <NativeSelectOption value="">選擇儲存庫</NativeSelectOption>
                    {repositories.map((repo, index) => (
                      <NativeSelectOption key={repo.owner + '/' + repo.name} value={String(index)}>
                        {repo.owner}/{repo.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    key={repoIndex}
                    name="issueNumber"
                    aria-label="選擇議題"
                    required
                    defaultValue=""
                    disabled={busy || !issueChoices.length}
                    className="w-full"
                  >
                    <NativeSelectOption value="">選擇議題</NativeSelectOption>
                    {issueChoices
                      .filter(
                        (issue) =>
                          !data.items.some(
                            (item) =>
                              item.issueRef?.ownerHandle ===
                                repositories[Number(repoIndex)]?.owner &&
                              item.issueRef.repo === repositories[Number(repoIndex)]?.name &&
                              item.issueRef.number === issue.number,
                          ),
                      )
                      .map((issue) => (
                        <NativeSelectOption key={issue.number} value={issue.number}>
                          #{issue.number} {issue.title}
                        </NativeSelectOption>
                      ))}
                  </NativeSelect>
                </>
              )}
              <Button
                type="submit"
                disabled={busy}
                className="rounded bg-secondary px-3 py-1.5 text-sm text-foreground hover:bg-accent"
              >
                連結議題
              </Button>
            </form>
          )}
        </div>
      )}

      {data.canWrite && (
        <details className="rounded-xl border border-border bg-card/60 p-3 text-xs">
          <summary className="cursor-pointer font-medium text-foreground">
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
              <Input
                name="name"
                required
                maxLength={60}
                placeholder="欄位名稱（如 優先級 / 稽核週期）"
                className="min-w-36 flex-1 rounded border border-border bg-background px-2.5 py-1"
              />
              <NativeSelect
                name="fieldKind"
                value={fieldKind}
                onChange={(event) => setFieldKind(event.target.value)}
                className="rounded border border-border bg-background px-2 py-1"
              >
                <NativeSelectOption value="single_select">單選</NativeSelectOption>
                <NativeSelectOption value="iteration">週期 (Iteration)</NativeSelectOption>
                <NativeSelectOption value="text">文字</NativeSelectOption>
                <NativeSelectOption value="number">數字</NativeSelectOption>
                <NativeSelectOption value="date">日期</NativeSelectOption>
              </NativeSelect>
              {fieldKind === 'single_select' && (
                <Input
                  name="options"
                  placeholder="單選初始選項（逗號分隔）"
                  className="min-w-36 flex-1 rounded border border-border bg-background px-2.5 py-1"
                />
              )}
              <Button
                type="submit"
                disabled={busy}
                className="rounded bg-secondary px-2.5 py-1 text-foreground hover:bg-accent"
              >
                新增欄位
              </Button>
            </form>

            {data.fields.map((field) => (
              <div
                key={field.id}
                className="grid gap-1.5 rounded border border-border bg-background/60 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">
                    {field.name}{' '}
                    <span className="font-normal text-muted-foreground">({field.kind})</span>
                  </span>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void mutate({ action: 'delete', fieldId: field.id }, 'projectField')
                    }
                    className="text-rose-300 hover:underline"
                  >
                    刪除
                  </Button>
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
                    <Input
                      name="iterationTitle"
                      required
                      placeholder="週期名稱（如 Sprint 1）"
                      className="min-w-28 flex-1 rounded border border-border bg-card px-2 py-1"
                    />
                    <Input
                      name="startDate"
                      type="date"
                      required
                      className="rounded border border-border bg-card px-2 py-1"
                    />
                    <Input
                      name="durationDays"
                      type="number"
                      min={1}
                      max={365}
                      defaultValue={14}
                      required
                      className="w-20 rounded border border-border bg-card px-2 py-1"
                    />
                    <Button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-secondary px-2 py-1 text-foreground hover:bg-accent"
                    >
                      新增週期
                    </Button>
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
                    <Input
                      name="optionName"
                      required
                      placeholder="新增選項"
                      className="min-w-28 flex-1 rounded border border-border bg-card px-2 py-1"
                    />
                    <Button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-secondary px-2 py-1 text-foreground hover:bg-accent"
                    >
                      加入選項
                    </Button>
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
              className="grid content-start gap-2 rounded-xl border border-border bg-card/60 p-3"
            >
              <h2 className="text-sm font-semibold text-foreground">{col.label}</h2>
              {data.items
                .filter((item) => item.status === col.key)
                .map((item) => (
                  <div
                    key={item.id}
                    className="grid gap-2 rounded-lg border border-border bg-card p-3 text-sm"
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
                      <span
                        className={item.redacted ? 'italic text-muted-foreground' : 'font-medium'}
                      >
                        {item.title}
                      </span>
                    )}
                    {!item.redacted && data.fields.length > 0 && (
                      <div className="flex flex-wrap gap-1 text-xs text-muted-foreground">
                        {data.fields.map((field) => {
                          if (!Object.hasOwn(item.fieldValues, field.id)) return null
                          return (
                            <span key={field.id} className="rounded bg-muted px-1.5 py-0.5">
                              {field.name}: {formatFieldDisplay(field, item.fieldValues[field.id])}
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
                            <Button
                              type="button"
                              key={target.key}
                              disabled={busy}
                              onClick={() =>
                                void mutate({
                                  action: 'moveItem',
                                  itemId: item.id,
                                  status: target.key,
                                })
                              }
                              className="rounded bg-muted px-2 py-1 hover:bg-secondary"
                            >
                              → {target.label.split(' ')[0]}
                            </Button>
                          ))}
                        <Button
                          type="button"
                          disabled={busy}
                          onClick={() => void mutate({ action: 'removeItem', itemId: item.id })}
                          className="rounded bg-muted px-2 py-1 text-rose-300 hover:bg-secondary"
                        >
                          移除
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card/60">
          <Table className="w-full text-left text-xs">
            <TableHeader className="border-b border-border text-muted-foreground">
              <TableRow>
                <TableHead className="px-3 py-2">項目</TableHead>
                <TableHead className="px-3 py-2">狀態</TableHead>
                {data.fields.map((f) => (
                  <TableHead key={f.id} className="px-3 py-2">
                    {f.name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-800">
              {data.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="px-3 py-2 font-medium">
                    {item.redacted ? (
                      <span className="italic text-muted-foreground">{item.title}</span>
                    ) : (
                      item.title
                    )}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-foreground">{item.status}</TableCell>
                  {data.fields.map((field) => (
                    <TableCell key={field.id} className="px-3 py-2">
                      {item.redacted ? (
                        <span className="text-muted-foreground">—</span>
                      ) : data.canWrite &&
                        (field.kind === 'single_select' || field.kind === 'iteration') ? (
                        <NativeSelect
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
                          className="rounded border border-border bg-background px-1.5 py-0.5"
                        >
                          <NativeSelectOption value="">—</NativeSelectOption>
                          {field.kind === 'single_select'
                            ? field.options.map((opt) => (
                                <NativeSelectOption key={opt.id} value={opt.id}>
                                  {opt.name}
                                </NativeSelectOption>
                              ))
                            : field.iterations.map((cy) => (
                                <NativeSelectOption key={cy.id} value={cy.id}>
                                  {cy.title}
                                </NativeSelectOption>
                              ))}
                        </NativeSelect>
                      ) : (
                        <span className="text-foreground">
                          {formatFieldDisplay(field, item.fieldValues[field.id])}
                        </span>
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  )
}
