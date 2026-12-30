import { IssueLabels } from './issues-labels.components'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { useForm } from '@tanstack/react-form'
import { useHotkey } from '@tanstack/react-hotkeys'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { formatRelativeAge } from '@/interfaces/shadcn/format'

export type IssueListView = {
  repositoryId: string
  canTriage: boolean
  canWrite: boolean
  items: Array<{
    id: string
    number: number
    title: string
    state: 'open' | 'closed'
    authorLabel: string
    labels: Array<string>
    assigneeEntries: Array<{ id: string; label: string }>
    milestoneNumber: number | null
    milestoneTitle: string | null
    updatedAt: number
    commentCount: number
  }>
}

export type MilestoneListView = {
  canWrite: boolean
  milestones: Array<{
    number: number
    title: string
    description: string
    dueOn: number | null
    state: 'open' | 'closed'
  }>
}

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function IssuesList({
  owner,
  repo,
  data,
  milestones,
  workflows,
  onCreateIssue,
  onCreateMilestone,
  onToggleMilestoneState,
}: {
  owner: string
  repo: string
  data: IssueListView
  milestones: MilestoneListView | null
  workflows: Array<{ id: string; name: string }>
  onCreateIssue: (payload: {
    title: string
    body: string
    labels: string
    milestoneNumber: number | null
  }) => Promise<{ number: number }>
  onCreateMilestone: (payload: { title: string; dueOn: number | null }) => Promise<void>
  onToggleMilestoneState: (number: number, nextState: 'open' | 'closed') => Promise<void>
}) {
  const [creating, setCreating] = useState(false)
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState<'all' | 'open' | 'closed'>('open')
  const [labelFilter, setLabelFilter] = useState('')
  const [authorFilter, setAuthorFilter] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch] = useDebouncedValue(searchInput, { wait: 200 })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  useHotkey('/', (event) => {
    event.preventDefault()
    setSearching(true)
    setTimeout(() => searchRef.current?.focus(), 0)
  })

  const issueForm = useForm({
    defaultValues: {
      title: '',
      body: '',
      labels: '',
      milestoneNumber: '',
    },
    onSubmit: async ({ value, formApi }) => {
      const title = value.title.trim()
      if (!title) return
      setBusy(true)
      setNote('')
      try {
        const res = await onCreateIssue({
          title,
          body: value.body.trim(),
          labels: value.labels.trim(),
          milestoneNumber: value.milestoneNumber ? Number(value.milestoneNumber) : null,
        })
        formApi.reset()
        setCreating(false)
        setNote(`已建立 #${res.number}`)
      } catch {
        setNote('建立議題失敗，請檢查標題與權限。')
      } finally {
        setBusy(false)
      }
    },
  })

  const labelOptions = [...new Set(data.items.flatMap((item) => item.labels))].sort()
  const authorOptions = [...new Set(data.items.map((item) => item.authorLabel))].sort()
  const assigneeOptions = [
    ...new Set(data.items.flatMap((item) => item.assigneeEntries.map((e) => e.label))),
  ].sort()

  const normalizedQuery = debouncedSearch.trim().toLowerCase()
  const visible = data.items.filter((item) => {
    if (filter !== 'all' && item.state !== filter) return false
    if (labelFilter && !item.labels.includes(labelFilter)) return false
    if (authorFilter && item.authorLabel !== authorFilter) return false
    if (assigneeFilter && !item.assigneeEntries.some((e) => e.label === assigneeFilter))
      return false
    if (!normalizedQuery) return true
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      `#${item.number}`.includes(normalizedQuery) ||
      item.labels.some((label) => label.toLowerCase().includes(normalizedQuery)) ||
      item.authorLabel.toLowerCase().includes(normalizedQuery)
    )
  })
  const openMilestones = (milestones?.milestones ?? []).filter((m) => m.state === 'open')

  return (
    <div className="grid gap-3">
      <header className="flex min-h-11 items-center justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight text-foreground">議題</h1>
        <Link
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary"
          to="/$owner/$repo/actions"
          params={{ owner, repo }}
        >
          Actions
        </Link>
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            size="icon"
            variant={searching ? 'secondary' : 'ghost'}
            aria-label="搜尋議題"
            className="size-10"
            onClick={() => {
              setSearching((v) => {
                const next = !v
                if (next) setTimeout(() => searchRef.current?.focus(), 0)
                else setSearchInput('')
                return next
              })
            }}
          >
            <Icon name="search" className="size-5" />
          </Button>
          {data.canWrite && (
            <Button
              type="button"
              size="icon"
              variant={creating ? 'secondary' : 'ghost'}
              aria-label={creating ? '取消新增' : '新增議題'}
              className="size-10"
              onClick={() => setCreating((value) => !value)}
            >
              <Icon name="plus" className="size-5" />
            </Button>
          )}
        </div>
      </header>
      {workflows.length > 0 && (
        <nav aria-label="Workflows" className="flex flex-wrap gap-3">
          {workflows.map((f) => (
            <Link
              key={f.id}
              className="inline-flex min-h-11 items-center text-sm text-primary"
              to="/$owner/$repo/actions"
              params={{ owner, repo }}
              search={{ flow: f.id }}
            >
              {f.name}
            </Link>
          ))}
        </nav>
      )}

      {searching && (
        <Input
          ref={searchRef}
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="搜尋標題、標籤、建立者或 #編號（按 /）"
          aria-label="搜尋議題"
          className="h-9 text-xs"
        />
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <NativeSelect
          aria-label="狀態篩選"
          value={filter}
          onChange={(e) => setFilter(e.target.value as 'all' | 'open' | 'closed')}
          className="h-8 shrink-0 text-xs"
        >
          <NativeSelectOption value="open">開啟中</NativeSelectOption>
          <NativeSelectOption value="closed">已關閉</NativeSelectOption>
          <NativeSelectOption value="all">全部</NativeSelectOption>
        </NativeSelect>
        {labelOptions.length > 0 && (
          <NativeSelect
            aria-label="標籤篩選"
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            className="h-8 shrink-0 text-xs"
          >
            <NativeSelectOption value="">標籤</NativeSelectOption>
            {labelOptions.map((label) => (
              <NativeSelectOption key={label} value={label}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        {authorOptions.length > 0 && (
          <NativeSelect
            aria-label="建立者篩選"
            value={authorFilter}
            onChange={(e) => setAuthorFilter(e.target.value)}
            className="h-8 shrink-0 text-xs"
          >
            <NativeSelectOption value="">建立者</NativeSelectOption>
            {authorOptions.map((author) => (
              <NativeSelectOption key={author} value={author}>
                {author}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        {assigneeOptions.length > 0 && (
          <NativeSelect
            aria-label="指派篩選"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-8 shrink-0 text-xs"
          >
            <NativeSelectOption value="">指派</NativeSelectOption>
            {assigneeOptions.map((assignee) => (
              <NativeSelectOption key={assignee} value={assignee}>
                {assignee}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>

      {data.canWrite && creating && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            const labels = formValue(e.currentTarget, 'labels')
            issueForm.setFieldValue('labels', labels)
            void issueForm.handleSubmit()
          }}
        >
          <issueForm.Field
            name="title"
            validators={{
              onChange: ({ value }) => (!value.trim() ? '請輸入議題標題' : undefined),
            }}
          >
            {(field) => (
              <div className="grid gap-1">
                <Input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  required
                  maxLength={200}
                  placeholder="新增議題標題（自動編號 #1, #2…）"
                />
                {field.state.meta.isTouched && field.state.meta.errors.length > 0 && (
                  <p className="text-xs text-destructive">{field.state.meta.errors[0]}</p>
                )}
              </div>
            )}
          </issueForm.Field>
          <issueForm.Field name="body">
            {(field) => (
              <Textarea
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
                rows={2}
                placeholder="詳細說明（選填，支援 Markdown 與 @handle 提及）"
              />
            )}
          </issueForm.Field>
          <div className="flex flex-wrap gap-2">
            {data.canTriage && <IssueLabels options={labelOptions} />}
            {data.canTriage && openMilestones.length > 0 && (
              <issueForm.Field name="milestoneNumber">
                {(field) => (
                  <NativeSelect
                    name={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                  >
                    <NativeSelectOption value="">無里程碑</NativeSelectOption>
                    {openMilestones.map((m) => (
                      <NativeSelectOption key={m.number} value={m.number}>
                        #{m.number} {m.title}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                )}
              </issueForm.Field>
            )}
            <Button type="submit" size="sm" disabled={busy}>
              建立議題
            </Button>
          </div>
          {note && <p className="text-xs text-amber-300">{note}</p>}
        </form>
      )}

      {note && !creating && (
        <p role="status" className="text-xs text-muted-foreground">
          {note}
        </p>
      )}

      <details className="border-y border-border py-2.5 text-xs">
        <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground tabular-nums">
          里程碑 ({milestones?.milestones.length ?? 0})
        </summary>
        <div className="mt-3 grid gap-2">
          {milestones?.canWrite && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                setBusy(true)
                setNote('')
                try {
                  const dueRaw = formValue(form, 'dueOn')
                  await onCreateMilestone({
                    title: formValue(form, 'title'),
                    dueOn: dueRaw ? Date.parse(dueRaw) : null,
                  })
                  form.reset()
                } catch {
                  setNote('建立里程碑失敗。')
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Input
                name="title"
                required
                maxLength={120}
                placeholder="新里程碑標題（如 Q2 稽核）"
                className="min-w-40 flex-1 text-xs"
              />
              <Input name="dueOn" type="date" className="text-xs" />
              <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                新增里程碑
              </Button>
            </form>
          )}
          {(milestones?.milestones ?? []).map((m) => (
            <div
              key={m.number}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 py-2 last:border-b-0"
            >
              <span>
                <span className="font-mono text-muted-foreground">#{m.number}</span> {m.title}
                {m.dueOn ? ` · 截止 ${new Date(m.dueOn).toISOString().slice(0, 10)}` : ''}
              </span>
              {milestones?.canWrite && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await onToggleMilestoneState(m.number, m.state === 'open' ? 'closed' : 'open')
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  {m.state === 'open' ? '關閉' : '重開'}
                </Button>
              )}
            </div>
          ))}
        </div>
      </details>

      {visible.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {visible.map((item) => (
            <Link
              key={item.id}
              to="/$owner/$repo/issues/$number"
              params={{ owner, repo, number: String(item.number) }}
              className="flex min-h-14 items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
            >
              <Icon
                name={item.state === 'open' ? 'circle-dot' : 'check'}
                className={
                  item.state === 'open'
                    ? 'mt-0.5 size-4 text-emerald-400'
                    : 'mt-0.5 size-4 text-violet-400'
                }
              />
              <div className="grid min-w-0 flex-1 gap-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 text-sm font-medium leading-snug text-foreground">
                    {item.title}{' '}
                    <span className="font-mono font-normal text-muted-foreground tabular-nums">
                      #{item.number}
                    </span>
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatRelativeAge(item.updatedAt)}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {[
                    item.authorLabel,
                    `留言 ${item.commentCount}`,
                    item.milestoneTitle,
                    item.assigneeEntries.length > 0
                      ? '指派 ' + item.assigneeEntries.map((e) => e.label).join('、')
                      : null,
                    ...item.labels,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">目前沒有符合條件的議題。</p>
      )}
    </div>
  )
}
