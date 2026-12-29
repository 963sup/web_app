import { IssueLabels } from './issues-labels.components'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Textarea } from '@/interfaces/shadcn/textarea'
import { useForm } from '@tanstack/react-form'
import { useHotkey } from '@tanstack/react-hotkeys'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'

export type IssueListView = {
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
  onCreateIssue,
  onCreateMilestone,
  onToggleMilestoneState,
}: {
  owner: string
  repo: string
  data: IssueListView
  milestones: MilestoneListView | null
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
  const [filter, setFilter] = useState<'all' | 'open' | 'closed'>('open')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch] = useDebouncedValue(searchInput, { wait: 200 })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  useHotkey('/', (event) => {
    event.preventDefault()
    searchRef.current?.focus()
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

  const normalizedQuery = debouncedSearch.trim().toLowerCase()
  const visible = data.items.filter((item) => {
    if (filter !== 'all' && item.state !== filter) return false
    if (!normalizedQuery) return true
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      `#${item.number}`.includes(normalizedQuery) ||
      item.labels.some((label) => label.toLowerCase().includes(normalizedQuery))
    )
  })
  const openMilestones = (milestones?.milestones ?? []).filter((m) => m.state === 'open')

  return (
    <div className="grid gap-4">
      {data.canWrite && (
        <Button type="button" onClick={() => setCreating((value) => !value)}>
          {creating ? '取消新增' : '新增議題'}
        </Button>
      )}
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
                  className="rounded border border-border bg-background px-3 py-1.5 text-sm"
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
                className="rounded border border-border bg-background px-3 py-1.5 text-sm"
              />
            )}
          </issueForm.Field>
          <div className="flex flex-wrap gap-2">
            <IssueLabels options={data.items.flatMap((item) => item.labels)} />
            {openMilestones.length > 0 && (
              <issueForm.Field name="milestoneNumber">
                {(field) => (
                  <NativeSelect
                    name={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    className="rounded border border-border bg-background px-2.5 py-1.5 text-sm"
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
            <Button
              type="submit"
              disabled={busy}
              className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
              建立議題
            </Button>
          </div>
          {note && <p className="text-xs text-amber-300">{note}</p>}
        </form>
      )}

      <details className="rounded-xl border border-border bg-card/60 p-3 text-xs">
        <summary className="cursor-pointer font-medium text-foreground">
          里程碑 ({milestones?.milestones.length ?? 0})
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
                className="min-w-40 flex-1 rounded border border-border bg-background px-2.5 py-1 text-xs"
              />
              <Input
                name="dueOn"
                type="date"
                className="rounded border border-border bg-background px-2 py-1 text-xs"
              />
              <Button
                type="submit"
                disabled={busy}
                className="rounded bg-secondary px-2.5 py-1 text-xs text-foreground hover:bg-accent"
              >
                新增里程碑
              </Button>
            </form>
          )}
          {(milestones?.milestones ?? []).map((m) => (
            <div
              key={m.number}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-background/60 px-3 py-2"
            >
              <span>
                <span className="font-mono text-muted-foreground">#{m.number}</span> {m.title}
                {m.dueOn ? ` · 截止 ${new Date(m.dueOn).toISOString().slice(0, 10)}` : ''}
              </span>
              {data.canWrite && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await onToggleMilestoneState(m.number, m.state === 'open' ? 'closed' : 'open')
                    } finally {
                      setBusy(false)
                    }
                  }}
                  className="rounded border border-border px-2 py-0.5 text-foreground hover:bg-muted"
                >
                  {m.state === 'open' ? '關閉' : '重開'}
                </Button>
              )}
            </div>
          ))}
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex gap-2">
          {(['open', 'closed', 'all'] as const).map((tab) => (
            <Button
              type="button"
              key={tab}
              onClick={() => setFilter(tab)}
              className={
                filter === tab
                  ? 'rounded bg-secondary px-3 py-1 font-medium text-foreground'
                  : 'rounded border border-border px-3 py-1 text-muted-foreground hover:text-foreground'
              }
            >
              {tab === 'open' ? '開啟中' : tab === 'closed' ? '已關閉' : '全部'}
            </Button>
          ))}
        </div>
        <Input
          ref={searchRef}
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="搜尋標題、標籤或 #編號（按 /）"
          aria-label="搜尋議題"
          className="h-8 w-full max-w-xs text-xs"
        />
      </div>

      <div className="grid gap-2">
        {visible.map((item) => (
          <Link
            key={item.id}
            to="/$owner/$repo/issues/$number"
            params={{ owner, repo, number: String(item.number) }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 hover:border-input"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">#{item.number}</span>
              <span className="font-medium text-foreground">{item.title}</span>
              {item.milestoneTitle && (
                <span className="rounded border border-sky-800 bg-sky-950/60 px-2 py-0.5 text-xs text-sky-300">
                  {item.milestoneTitle}
                </span>
              )}
              {item.assignees.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  指派 {item.assignees.length} 人
                </span>
              )}
              {item.labels.map((label) => (
                <span key={label} className="rounded bg-muted px-2 py-0.5 text-xs text-foreground">
                  {label}
                </span>
              ))}
            </div>
            <span
              className={
                item.state === 'open' ? 'text-xs text-emerald-400' : 'text-xs text-muted-foreground'
              }
            >
              {item.state}
            </span>
          </Link>
        ))}
        {!visible.length && (
          <p className="text-sm text-muted-foreground">目前沒有符合條件的議題。</p>
        )}
      </div>
    </div>
  )
}
