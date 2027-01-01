import { ConfirmAction } from '@/interfaces/shadcn/sheet'
import { skipToken, useMutation, useQuery } from '@tanstack/react-query'
import { ProjectFields } from './project-fields.components'
import type { BoardCommand } from '../application/project-api.dtos'
import type { ProjectFieldView, ProjectView } from '../application/project-workspace.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'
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
  { key: 'todo', label: '待辦' },
  { key: 'in_progress', label: '進行中' },
  { key: 'done', label: '完成' },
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
  const [adding, setAdding] = useState<'draft' | 'issue' | 'external'>()
  const [repo, setRepo] = useState('')
  const [table, setTable] = useState(false)
  const chosen =
    adding === 'issue' ? repositories.find((r) => r.owner + '/' + r.name === repo) : undefined
  const issues = useQuery({
    queryKey: ['workspace', 'project-issues', chosen?.owner, chosen?.name],
    queryFn: chosen ? () => loadIssues(chosen.owner, chosen.name) : skipToken,
  })
  const issueChoices = (issues.data ?? []).filter(
    (issue) =>
      !data.items.some(
        ({ issueRef: ref }) =>
          ref &&
          ref.ownerHandle === chosen?.owner &&
          ref.repo === chosen.name &&
          ref.number === issue.number,
      ),
  )
  const { mutate, isPending: busy, isError } = useMutation({ mutationFn: onMutate })
  function save(payload: BoardCommand, form: HTMLFormElement) {
    if (!busy) mutate(payload, { onSuccess: () => form.reset() })
  }
  function itemTitle({ title, issueRef: ref, redacted }: ProjectView['items'][number]) {
    if (redacted) return <span className="italic text-muted-foreground">{title}</span>
    return ref ? (
      <Link
        to="/$owner/$repo/issues/$number"
        params={{ owner: ref.ownerHandle, repo: ref.repo, number: String(ref.number) }}
        className="font-medium text-primary hover:underline"
      >
        {ref.ownerHandle}/{ref.repo}#{ref.number} · {title}
      </Link>
    ) : (
      title
    )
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
          <div role="group" aria-label="顯示方式" className="flex rounded-lg bg-muted p-1">
            {[false, true].map((next) => (
              <Button
                key={String(next)}
                aria-pressed={table === next}
                variant={table === next ? 'default' : 'ghost'}
                onClick={() => setTable(next)}
              >
                {next ? '表格' : '看板'}
              </Button>
            ))}
          </div>
          {data.nextState && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                data.nextState &&
                mutate({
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
        <>
          <div className="flex flex-wrap gap-2">
            {(['draft', 'issue'] as const).map((mode) => {
              const open = mode === adding || (mode === 'issue' && adding === 'external')
              return (
                <Button
                  key={mode}
                  disabled={busy}
                  aria-expanded={open}
                  variant={mode === 'draft' ? 'default' : 'outline'}
                  onClick={() => setAdding(open ? undefined : mode)}
                >
                  {mode === 'draft' ? '新增草稿' : '連結既有議題'}
                </Button>
              )
            })}
          </div>
          {adding && (
            <form
              key={adding}
              className="grid gap-3 rounded-xl border bg-card p-4"
              onSubmit={submitForm((form) => {
                if (adding === 'draft')
                  return save({ action: 'addDraft', title: formValue(form, 'title') }, form)
                const ref =
                  adding === 'external'
                    ? formValue(form, 'externalRef')
                    : repo + '#' + formValue(form, 'issueNumber')
                const match = /^([^/\s]+)\/([^#/\s]+)#([1-9]\d*)$/.exec(ref)
                if (!match) return
                const issueNumber = Number(match[3])
                if (
                  adding === 'issue' &&
                  (!chosen || !issueChoices.some((issue) => issue.number === issueNumber))
                )
                  return
                save(
                  { action: 'addIssue', issueOwner: match[1], issueRepo: match[2], issueNumber },
                  form,
                )
              })}
            >
              {adding === 'draft' ? (
                <Input
                  name="title"
                  aria-label="草稿標題"
                  required
                  pattern=".*\S.*"
                  disabled={busy}
                  maxLength={120}
                  placeholder="新增草稿項目"
                />
              ) : (
                <>
                  {adding === 'external' ? (
                    <Input
                      name="externalRef"
                      aria-label="議題位置"
                      required
                      disabled={busy}
                      pattern="[^\/\s]+/[^#\/\s]+#[1-9]\d*"
                      title="請使用 owner/repo#編號"
                      placeholder="owner/repo#編號"
                    />
                  ) : (
                    <>
                      <NativeSelect
                        aria-label="選擇儲存庫"
                        required
                        value={chosen ? repo : ''}
                        disabled={busy}
                        onChange={(e) => setRepo(e.target.value)}
                        className="w-full"
                      >
                        <NativeSelectOption value="">選擇儲存庫</NativeSelectOption>
                        {repositories
                          .map((r) => r.owner + '/' + r.name)
                          .map((name) => selectOption(name))}
                      </NativeSelect>
                      {chosen &&
                        (issues.isError ? (
                          <Button variant="outline" onClick={() => void issues.refetch()}>
                            重試載入議題
                          </Button>
                        ) : issues.isPending || !issueChoices.length ? (
                          <p role="status">{issues.isPending ? '載入中…' : '沒有可連結的議題。'}</p>
                        ) : (
                          <NativeSelect
                            key={repo}
                            name="issueNumber"
                            aria-label="選擇議題"
                            required
                            disabled={busy}
                            className="w-full"
                          >
                            <NativeSelectOption value="">選擇議題</NativeSelectOption>
                            {issueChoices.map((issue) => (
                              <NativeSelectOption key={issue.number} value={issue.number}>
                                #{issue.number} {issue.title}
                              </NativeSelectOption>
                            ))}
                          </NativeSelect>
                        ))}
                    </>
                  )}
                  <Button
                    disabled={busy}
                    variant="ghost"
                    onClick={() => setAdding(adding === 'issue' ? 'external' : 'issue')}
                  >
                    {adding === 'external' ? '選擇目前範圍儲存庫' : '連結其他儲存庫'}
                  </Button>
                </>
              )}
              <Button
                type="submit"
                disabled={
                  busy ||
                  (adding === 'issue' && (!chosen || issues.isError || !issueChoices.length))
                }
              >
                {adding === 'draft' ? '加入' : '連結議題'}
              </Button>
            </form>
          )}
          <ProjectFields fields={data.fields} {...{ busy, mutate, save }} />
        </>
      )}
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          操作失敗，請確認格式、週期與存取權限。
        </p>
      )}
      {!table ? (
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
                    {itemTitle(item)}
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
                              size="sm"
                              variant="outline"
                              key={target.key}
                              disabled={busy}
                              className="min-h-10 px-2 text-xs"
                              onClick={() =>
                                mutate({
                                  action: 'moveItem',
                                  itemId: item.id,
                                  status: target.key,
                                })
                              }
                            >
                              → {target.label}
                            </Button>
                          ))}
                        <ConfirmAction
                          label="移除"
                          disabled={busy}
                          subject={'從專案移除「' + item.title + '」？'}
                          confirm={() => mutate({ action: 'removeItem', itemId: item.id })}
                        />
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
            <TableBody>
              {data.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="min-w-36 whitespace-normal break-words">
                    {itemTitle(item)}
                  </TableCell>
                  <TableCell>{columns.find((c) => c.key === item.status)?.label}</TableCell>
                  {data.fields.map((field) => (
                    <TableCell key={field.id} className="px-3 py-2">
                      {item.redacted ? (
                        <span className="text-muted-foreground">—</span>
                      ) : data.canWrite &&
                        (field.kind === 'single_select' || field.kind === 'iteration') ? (
                        <NativeSelect
                          aria-label={item.title + ' · ' + field.name}
                          disabled={busy}
                          value={String(item.fieldValues[field.id] ?? '')}
                          onChange={(e) =>
                            mutate({
                              action: 'setItemField',
                              itemId: item.id,
                              fieldId: field.id,
                              value: e.target.value || null,
                            })
                          }
                          className="h-7 text-xs"
                        >
                          <NativeSelectOption value="">—</NativeSelectOption>
                          {(field.kind === 'single_select' ? field.options : field.iterations).map(
                            (option) =>
                              selectOption(
                                option.id,
                                'name' in option ? option.name : option.title,
                              ),
                          )}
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
