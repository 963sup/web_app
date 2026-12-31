import { ProjectFields } from './project-fields.components'
import { formValue } from './project-form.hooks'
import type { BoardCommand } from '../application/project-api.dtos'
import type { ProjectFieldView, ProjectView } from '../application/project-workspace.dtos'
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

export function ProjectBoard({
  data,
  onMutate,
  repositories,
  loadIssues,
}: {
  data: ProjectView
  repositories: ReadonlyArray<{ owner: string; name: string }>
  loadIssues: (owner: string, repo: string) => Promise<Array<{ number: number; title: string }>>
  onMutate: (payload: BoardCommand) => Promise<void>
}) {
  const [adding, setAdding] = useState<'draft' | 'issue' | null>(null)
  const [external, setExternal] = useState(false)
  const [repoIndex, setRepoIndex] = useState('')
  const [issueChoices, setIssueChoices] = useState<Array<{ number: number; title: string }>>([])
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function mutate(payload: BoardCommand) {
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload)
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
          <h1 className="flex flex-wrap items-baseline gap-2 text-2xl font-bold tracking-tight">
            <span>
              <span className="font-mono text-lg text-muted-foreground tabular-nums">
                #{data.project.number}
              </span>{' '}
              {data.project.title}
            </span>
            {data.project.closed && (
              <span className="text-xs font-normal text-muted-foreground">· 已關閉</span>
            )}
          </h1>
          {data.project.description && (
            <p className="text-sm text-muted-foreground">{data.project.description}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-1 text-xs">
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'board' ? 'default' : 'ghost'}
              className="h-7 whitespace-nowrap"
              onClick={() => setViewMode('board')}
            >
              看板
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'table' ? 'default' : 'ghost'}
              className="h-7 whitespace-nowrap"
              onClick={() => setViewMode('table')}
            >
              表格
            </Button>
          </div>
          {data.nextState && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                data.nextState &&
                void mutate({
                  action: 'state',
                  state: data.nextState,
                })
              }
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
                className="min-w-0 flex-1"
              />
              <Button type="submit" size="sm" disabled={busy}>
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

      {data.canWrite && <ProjectFields fields={data.fields} busy={busy} mutate={mutate} />}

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
                      <p className="text-xs text-muted-foreground">
                        {data.fields
                          .filter((field) => Object.hasOwn(item.fieldValues, field.id))
                          .map(
                            (field) =>
                              `${field.name}: ${formatFieldDisplay(field, item.fieldValues[field.id])}`,
                          )
                          .join(' · ')}
                      </p>
                    )}
                    {data.canWrite && (
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {columns
                          .filter((c) => c.key !== col.key)
                          .map((target) => (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              key={target.key}
                              disabled={busy}
                              className="h-7 px-2 text-xs"
                              onClick={() =>
                                void mutate({
                                  action: 'moveItem',
                                  itemId: item.id,
                                  status: target.key,
                                })
                              }
                            >
                              → {target.label.split(' ')[0]}
                            </Button>
                          ))}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                          onClick={() => void mutate({ action: 'removeItem', itemId: item.id })}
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
                          className="h-7 text-xs"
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
