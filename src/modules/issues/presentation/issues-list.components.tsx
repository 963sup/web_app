import type { IssueListView, MilestoneListView } from '../application/issues-workspace.dtos'
import { IssueLabels, LabelBadges } from './issues-labels.components'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { RequiredText, formValue, submitForm } from '@/interfaces/shadcn/input'
import {
  NativeSelect,
  NativeSelectOption,
  SelectFilter,
  selectOption,
} from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { useForm, useStore } from '@tanstack/react-form'
import { ListTools } from '@/interfaces/shadcn/result-group'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { useHotkey } from '@tanstack/react-hotkeys'
import { formatRelativeAge } from '@/interfaces/shadcn/format'

type Filters = {
  q?: string
  filter?: string
  labelFilter?: string
  assigneeFilter?: string
  authorFilter?: string
}
export function parseIssuesList(s: Record<string, unknown>): Filters {
  return {
    filter:
      typeof s.filter === 'string' && ['open', 'closed', 'all'].includes(s.filter)
        ? s.filter
        : undefined,
    authorFilter: typeof s.authorFilter === 'string' ? s.authorFilter : undefined,
    labelFilter: typeof s.labelFilter === 'string' ? s.labelFilter : undefined,
    assigneeFilter: typeof s.assigneeFilter === 'string' ? s.assigneeFilter : undefined,
    q: typeof s.q === 'string' ? s.q : undefined,
  }
}
export function IssuesList({
  filters,
  setFilters,
  owner,
  repo,
  data,
  milestones,
  workflows,
  onCreateIssue,
}: {
  filters: Filters
  setFilters: (filters: Filters) => void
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
}) {
  const input = useRef<HTMLInputElement>(null)
  useHotkey('/', (event) => {
    event.preventDefault()
    input.current?.focus()
  })
  const [creating, setCreating] = useState(false)
  const [debouncedSearch] = useDebouncedValue(filters.q ?? '', { wait: 200 })
  const { filter = 'open', authorFilter = '', labelFilter = '', assigneeFilter = '' } = filters
  const [note, setNote] = useState('')
  const issueForm = useForm({
    defaultValues: { title: '', body: '', labels: '', milestoneNumber: '' },
    onSubmit: async ({ value, formApi }) => {
      const title = value.title.trim()
      if (!title) return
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
      }
    },
  })

  const busy = useStore(issueForm.store, (state) => state.isSubmitting)
  const values = useStore(issueForm.store, (state) => state.values)
  const bind = (name: keyof typeof values) => ({
    name,
    value: values[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      issueForm.setFieldValue(name, e.target.value),
  })
  const labelOptions = Object.keys(data.labelCatalog)
  const authorOptions = [...new Set(data.items.map((item) => item.authorLabel))].sort()
  const assigneeOptions = [
    ...new Set(data.items.flatMap((item) => item.assigneeEntries.map((e) => e.label))),
  ].sort()

  const normalizedQuery = filters.q ? debouncedSearch.trim().toLowerCase() : ''
  const visible = data.items.filter((item) => {
    if (filter !== 'all' && item.state !== filter) return false
    if (labelFilter && !item.labels.includes(labelFilter)) return false
    if (authorFilter && item.authorLabel !== authorFilter) return false
    if (assigneeFilter && !item.assigneeEntries.some((e) => e.label === assigneeFilter))
      return false
    return [item.title, '#' + item.number, item.authorLabel, ...item.labels].some((text) =>
      text.toLowerCase().includes(normalizedQuery),
    )
  })
  const openMilestones = milestones?.assignable ?? []

  return (
    <div className="grid min-w-0 gap-3">
      <ListTools
        input={input}
        count={visible.length}
        query={filters.q}
        search={(q) => setFilters({ ...filters, q: q || undefined })}
        busy={busy}
        toggle={
          data.canWrite
            ? () => {
                setNote('')
                setCreating(!creating)
              }
            : undefined
        }
        title="議題"
        action={creating ? '取消新增' : '新增議題'}
        reset={
          filters.q || filter !== 'open' || labelFilter || authorFilter || assigneeFilter
            ? () => setFilters({})
            : undefined
        }
      >
        <NativeSelect
          aria-label="狀態篩選"
          value={filter}
          onChange={(e) => setFilters({ ...filters, filter: e.target.value })}
        >
          <NativeSelectOption value="open">開啟中</NativeSelectOption>
          <NativeSelectOption value="closed">已關閉</NativeSelectOption>
          <NativeSelectOption value="all">全部</NativeSelectOption>
        </NativeSelect>
        {(
          [
            ['標籤', 'labelFilter', labelOptions],
            ['建立者', 'authorFilter', authorOptions],
            ['指派', 'assigneeFilter', assigneeOptions],
          ] as const
        ).map(([label, key, options]) => (
          <SelectFilter
            key={key}
            label={label}
            options={options}
            value={filters[key] ?? ''}
            onChange={(value) => setFilters({ ...filters, [key]: value })}
          />
        ))}
      </ListTools>
      <nav
        aria-label="議題管理"
        className="flex flex-wrap gap-4 border-b text-sm font-medium text-muted-foreground"
      >
        <Link className="py-3" to="/$owner/$repo/labels" params={{ owner, repo }}>
          標籤 · {labelOptions.length}
        </Link>
        <Link className="py-3" to="/$owner/$repo/milestones" params={{ owner, repo }}>
          里程碑 · {milestones?.milestones.length ?? 0}
        </Link>
        <Link className="py-3" to="/$owner/$repo/actions" params={{ owner, repo }}>
          Actions
        </Link>
      </nav>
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

      {data.canWrite && creating && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={submitForm((form) => {
            issueForm.setFieldValue('labels', formValue(form, 'labels'))
            void issueForm.handleSubmit()
          })}
        >
          <RequiredText label="議題標題" placeholder="新增議題標題" {...bind('title')} />
          <Textarea
            {...bind('body')}
            aria-label="詳細說明"
            rows={2}
            placeholder="詳細說明（選填，支援 Markdown 與 @handle 提及）"
          />
          <div className="flex flex-wrap gap-2">
            {data.canTriage && <IssueLabels options={labelOptions} />}
            {data.canTriage && openMilestones.length > 0 && (
              <NativeSelect aria-label="里程碑" {...bind('milestoneNumber')}>
                <NativeSelectOption value="">無里程碑</NativeSelectOption>
                {openMilestones.map((m) => selectOption(m.number, '#' + m.number + ' ' + m.title))}
              </NativeSelect>
            )}
            <Button type="submit" size="sm" disabled={busy}>
              建立議題
            </Button>
          </div>
        </form>
      )}
      {note && (
        <p role={creating ? 'alert' : 'status'} className="text-sm text-muted-foreground">
          {note}
        </p>
      )}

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
                  <p className="min-w-0 text-sm font-medium leading-snug wrap-anywhere">
                    {item.title}{' '}
                    <span className="font-mono font-normal text-muted-foreground tabular-nums">
                      #{item.number}
                    </span>
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatRelativeAge(item.updatedAt)}
                  </span>
                </div>
                <LabelBadges names={item.labels} catalog={data.labelCatalog} />
                <p className="truncate text-xs text-muted-foreground">
                  {[
                    item.authorLabel,
                    `留言 ${item.commentCount}`,
                    item.milestoneTitle,
                    item.assigneeEntries.length > 0
                      ? '指派 ' + item.assigneeEntries.map((e) => e.label).join('、')
                      : null,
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
