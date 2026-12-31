import type { WorkflowCommand } from '../application/automation-api.dtos'
import type {
  ActionsView,
  Flow,
  Person,
  RevisionItem,
  Run,
} from '../application/automation-workspace.dtos'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'

/** URL search state for selecting a workflow, run, or management mode on the Actions page. */
export type Selection = {
  flow?: string
  run?: string
  mode?: 'new' | 'configure' | 'edit' | 'dispatch'
}

type SendCommand = (command: WorkflowCommand) => Promise<{
  person?: Person
  error?: string
  id?: string
  runId?: string
  revisions?: Array<RevisionItem>
}>

type Props = {
  data: ActionsView
  owner: string
  repo: string
  search: Selection
  reload: () => void
  go: (next: Selection) => Promise<void>
  send: SendCommand
}

const TEMPLATE_TITLE = '異常自動建立 Issue'
const cardClass = 'space-y-3 rounded-xl border bg-card p-4'
const rowClass =
  'flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted'

const approvalLabels: Record<Flow['approvalStatus'], string> = {
  none: '未批准自動寫入',
  active: '已批准',
  needs_reapproval: '儲存庫已轉移，需重新批准',
  blocked: '批准者目前無權執行',
}

type RunFilter = 'all' | 'active' | 'success' | 'failure' | 'needs_reconciliation' | 'manual' | 'event'

const filterOptions: ReadonlyArray<{ id: RunFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'active', label: '進行中' },
  { id: 'success', label: '成功' },
  { id: 'failure', label: '失敗' },
  { id: 'needs_reconciliation', label: '待對帳' },
  { id: 'manual', label: '手動' },
  { id: 'event', label: '事件' },
]

function formatDuration(startedAt: number | null, endedAt: number | null): string | null {
  if (startedAt === null || endedAt === null || endedAt < startedAt) return null
  const ms = endedAt - startedAt
  if (ms < 1000) return ms + ' ms'
  const seconds = Math.floor(ms / 1000)
  if (seconds < 60) return seconds + 's'
  const minutes = Math.floor(seconds / 60)
  return minutes + 'm ' + (seconds % 60) + 's'
}

function persistedSummary(run: Run): string {
  const recorded = run.steps.find((step) => step.id === 'summary')?.summary
  if (recorded) return recorded
  if (run.reason) return run.reason
  if (run.status === 'needs_reconciliation') return '寫入結果尚未確認，請先對帳'
  return '無法完成檢查或寫入，請確認權限及來源'
}

function ReconcilePanel({
  run,
  busy,
  submit,
}: {
  run: Run
  busy: boolean
  submit: (command: WorkflowCommand) => Promise<void>
}) {
  const [note, setNote] = useState('')
  const [issueText, setIssueText] = useState('')
  const trimmedIssue = issueText.trim()
  const parsedIssue =
    trimmedIssue && /^\d+$/.test(trimmedIssue) ? Number.parseInt(trimmedIssue, 10) : undefined
  const invalidIssue = !run.preview && trimmedIssue !== '' && (!parsedIssue || parsedIssue < 1)

  return (
    <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
      <h3 className="font-semibold">人工對帳</h3>
      <p className="text-sm text-muted-foreground">
        確認外部寫入是否實際完成後，再選擇收尾方式；系統禁止直接重跑未對帳的執行紀錄。
      </p>
      {!run.preview && (
        <label className="block text-sm">
          已建立的追蹤 Issue 編號（選填）
          <Input
            inputMode="numeric"
            placeholder="例如 42"
            disabled={busy}
            value={issueText}
            onChange={(e) => setIssueText(e.target.value)}
          />
        </label>
      )}
      <label className="block text-sm">
        對帳備註（選填）
        <Input
          maxLength={240}
          placeholder="說明查核依據"
          disabled={busy}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={busy || invalidIssue}
          onClick={() =>
            void submit({
              action: 'reconcile',
              runId: run.id,
              resolution: 'confirm_success',
              ...(note.trim() ? { note: note.trim() } : {}),
              ...(!run.preview && parsedIssue ? { issueNumber: parsedIssue } : {}),
            })
          }
        >
          確認已完成寫入
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void submit({
              action: 'reconcile',
              runId: run.id,
              resolution: 'confirm_failure',
              ...(note.trim() ? { note: note.trim() } : {}),
            })
          }
        >
          確認未完成（標記失敗）
        </Button>
      </div>
    </div>
  )
}

function RunSummary({
  run,
  owner,
  repo,
  busy,
  submit,
}: {
  run: Run
  owner: string
  repo: string
  busy: boolean
  submit: (command: WorkflowCommand) => Promise<void>
}) {
  const result = run.result
  const summary = persistedSummary(run)
  const headingState = run.conclusion ?? run.status
  const duration = formatDuration(run.started, run.ended)

  return (
    <section className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">
          Run #{run.number} · {headingState}
          {run.attempt > 1 ? ' · Attempt ' + run.attempt : ''}
          {duration ? ' · ' + duration : ''}
        </h2>
        {run.canRerun && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() =>
              void submit({
                action: 'rerun',
                sourceRunId: run.id,
                requestId: crypto.randomUUID(),
              })
            }
          >
            Re-run workflow
          </Button>
        )}
      </div>
      <p>
        {run.flow.name} · v{run.flow.revision} · {run.flow.target}
      </p>
      <p className="text-sm text-muted-foreground">
        {run.event ? 'Milestone closed · Actions Bot · 觸發者 ' : '手動 · '}
        {run.actor} · {new Date(run.started).toLocaleString()} ·{' '}
        {run.preview ? '預覽' : '正式執行'}
      </p>
      {run.rerunOf && <p className="text-sm text-muted-foreground">重跑自前一次失敗紀錄</p>}
      {run.event && (
        <p>
          批准者 {run.flow.approver} · {run.event.id}
        </p>
      )}
      <p className="break-all">
        預定負責人 · {run.flow.people.map((person) => person.label).join('、') || '未指定'}
      </p>
      {run.status === 'needs_reconciliation' && (
        <p role="alert" className="text-sm text-amber-600 dark:text-amber-400">
          {run.reason ?? '寫入結果尚未確認，請先對帳再決定是否重試。'}
        </p>
      )}
      {run.status !== 'needs_reconciliation' && run.reason && <p role="alert">{run.reason}</p>}
      {run.canReconcile && <ReconcilePanel run={run} busy={busy} submit={submit} />}
      {(run.conclusion || run.status === 'needs_reconciliation') && (
        <>
          <h3 className="font-semibold">Job Summary</h3>
          <p>
            {result && result.count !== null && '未結 ' + result.count + ' 筆 · '}
            {summary}{' '}
            {result?.number && (
              <Link
                className="text-primary underline"
                to="/$owner/$repo/issues/$number"
                params={{ owner, repo, number: String(result.number) }}
              >
                Issue #{result.number}
              </Link>
            )}
          </p>
          <details>
            <summary className="cursor-pointer py-3">
              check · {headingState}
              {duration ? ' · ' + duration : ''} · Logs
            </summary>
            <ol className="space-y-2 text-sm">
              {run.steps.map((step) => {
                const stepDuration = formatDuration(step.startedAt, step.endedAt)
                return (
                  <li key={step.id}>
                    {step.id} · {step.action} · {step.status}
                    {step.errorKind ? ' (' + step.errorKind + ')' : ''}
                    {stepDuration ? ' · ' + stepDuration : ''}
                    {step.summary ? ' · ' + step.summary : ''}
                  </li>
                )
              })}
            </ol>
          </details>
        </>
      )}
    </section>
  )
}

function WorkflowForm({
  data,
  owner,
  repo,
  editing,
  busy,
  link,
  send,
  setBusy,
  setError,
  submit,
}: {
  data: ActionsView
  owner: string
  repo: string
  editing?: Flow
  busy: boolean
  link: (next: Selection) => {
    to: '/$owner/$repo/actions'
    params: { owner: string; repo: string }
    search: Selection
  }
  send: SendCommand
  setBusy: (value: boolean) => void
  setError: (value: string) => void
  submit: (command: WorkflowCommand) => Promise<void>
}) {
  const [name, setName] = useState(editing?.name ?? TEMPLATE_TITLE)
  const [milestone, setMilestone] = useState(editing?.milestone ?? '')
  const [selected, select] = useState(editing?.labels ?? [])
  const [closed, setClosed] = useState(editing?.closed ?? false)
  const [people, setPeople] = useState<Array<Person>>(editing?.people ?? [])
  const [term, setTerm] = useState('')
  const [candidate, setCandidate] = useState<Person | null>(null)

  async function findPerson() {
    setBusy(true)
    setError('')
    setCandidate(null)
    try {
      const result = await send({ action: 'candidate', term })
      if (result.person) setCandidate(result.person)
      else setError(result.error ?? '找不到合資格的使用者')
    } catch {
      setError('查詢失敗，請重試')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className={cardClass}
      onSubmit={(e) => {
        e.preventDefault()
        void submit({
          ...(editing
            ? { action: 'edit' as const, id: editing.id, generation: editing.generation }
            : { action: 'create' as const }),
          name,
          milestone,
          selected,
          closed,
          assignees: people.map((person) => person.id),
        })
      }}
    >
      <h2 className="font-semibold">
        {editing ? 'Edit' : 'Configure'} · {owner}/{repo}
      </h2>
      <label className="block">
        名稱
        <Input
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="block">
        Milestone
        <NativeSelect required value={milestone} onChange={(e) => setMilestone(e.target.value)}>
          <NativeSelectOption value="">選取里程碑</NativeSelectOption>
          {data.milestones.map((item) => (
            <NativeSelectOption key={item.id} value={item.id}>
              #{item.number} {item.title}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      <fieldset className="space-y-2">
        <legend>Triggers</legend>
        <p>手動執行 · workflow_dispatch</p>
        <Button
          type="button"
          variant={closed ? 'default' : 'outline'}
          aria-pressed={closed}
          onClick={() => setClosed(!closed)}
        >
          Milestone closed
        </Button>
        {closed && <p>儲存後須另行批准此版本，關閉指定里程碑時才會自動建立追蹤單。</p>}
      </fieldset>
      <fieldset className="space-y-2">
        <legend>Assignees · {people.length}/10</legend>
        {people.map((person) => (
          <Button
            type="button"
            key={person.id}
            variant="outline"
            onClick={() => setPeople(people.filter((item) => item.id !== person.id))}
          >
            {person.label} ×
          </Button>
        ))}
        <div className="flex gap-2">
          <Input
            aria-label="搜尋負責人"
            placeholder="@handle 或使用者 ID"
            disabled={busy}
            value={term}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void findPerson()
              }
            }}
            onChange={(e) => {
              setTerm(e.target.value)
              setCandidate(null)
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={busy || !term.trim() || people.length >= 10}
            onClick={() => void findPerson()}
          >
            搜尋
          </Button>
        </div>
        {candidate && (
          <Button
            type="button"
            disabled={people.some((person) => person.id === candidate.id) || people.length >= 10}
            onClick={() => {
              setPeople([...people, candidate])
              setTerm('')
              setCandidate(null)
            }}
          >
            加入 {candidate.label}
          </Button>
        )}
      </fieldset>
      {!data.milestones.length && <p>請先在 Issues 建立里程碑。</p>}
      <fieldset className="flex flex-wrap gap-2">
        <legend>標籤（選填，最多 10 個）</legend>
        {[...new Set([...data.labels, ...selected])].map((label) => (
          <Button
            type="button"
            variant={selected.includes(label) ? 'default' : 'outline'}
            aria-pressed={selected.includes(label)}
            key={label}
            onClick={() =>
              select(
                selected.includes(label)
                  ? selected.filter((item) => item !== label)
                  : [...selected, label],
              )
            }
          >
            {label}
          </Button>
        ))}
      </fieldset>
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={busy || !name.trim() || !milestone || selected.length > 10}
        >
          儲存
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link {...link({ flow: editing?.id })} />}
        >
          取消
        </Button>
      </div>
    </form>
  )
}

function WorkflowDetail({
  flow,
  owner,
  repo,
  canWrite,
  mode,
  busy,
  preview,
  request,
  setPreview,
  setRequest,
  link,
  send,
  submit,
  dispatch,
}: {
  flow: Flow
  owner: string
  repo: string
  canWrite: boolean
  mode: Selection['mode']
  busy: boolean
  preview: boolean
  request: string
  setPreview: (value: boolean) => void
  setRequest: (value: string) => void
  link: (next: Selection) => {
    to: '/$owner/$repo/actions'
    params: { owner: string; repo: string }
    search: Selection
  }
  send: SendCommand
  submit: (command: WorkflowCommand) => Promise<void>
  dispatch: (target: Pick<Flow, 'id' | 'revision'>, read: boolean, key: string) => void
}) {
  const [history, setHistory] = useState<Array<RevisionItem> | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const approvalText =
    flow.approvalStatus === 'active' || flow.approvalStatus === 'blocked'
      ? approvalLabels[flow.approvalStatus] + (flow.approver ? ' · ' + flow.approver : '')
      : approvalLabels[flow.approvalStatus]

  async function toggleHistory() {
    if (history !== null) {
      setHistory(null)
      setHistoryError('')
      return
    }
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const answer = await send({ action: 'revisions', id: flow.id })
      if (answer.error || !answer.revisions) setHistoryError(answer.error ?? '無法讀取版本歷史')
      else setHistory(answer.revisions)
    } catch {
      setHistoryError('無法讀取版本歷史')
    } finally {
      setHistoryLoading(false)
    }
  }

  return (
    <section className={cardClass}>
      <h2 className="font-bold">
        {flow.name} · v{flow.revision}
      </h2>
      <p>
        {owner}/{repo} · {flow.target} · {flow.labels.join('、')}
      </p>
      <p>Triggers · 手動{flow.closed ? '、Milestone closed' : ''}</p>
      <p className="break-all">
        Assignees · {flow.people.map((person) => person.label).join('、') || '未指定'}
      </p>
      {flow.closed && (
        <div className="space-y-2">
          <p>{approvalText}</p>
          {flow.approvalAction && (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() =>
                flow.approvalAction &&
                void submit({
                  action: flow.approvalAction,
                  id: flow.id,
                  generation: flow.generation,
                })
              }
            >
              {flow.approvalAction === 'revoke' ? '撤銷自動寫入' : '批准 Actions Bot 建單與指派'}
            </Button>
          )}
        </div>
      )}
      {canWrite &&
        (mode === 'dispatch' && flow.canRun ? (
          <div className="space-y-3">
            <h3>Run workflow</h3>
            <label>
              執行模式
              <NativeSelect
                disabled={busy}
                value={preview ? 'preview' : 'live'}
                onChange={(e) => {
                  setPreview(e.target.value === 'preview')
                  setRequest('')
                }}
              >
                <NativeSelectOption value="preview">預覽</NativeSelectOption>
                <NativeSelectOption value="live">正式執行</NativeSelectOption>
              </NativeSelect>
            </label>
            {!preview && (
              <p>
                確認在 {owner}/{repo} 為 {flow.target} 建立最多一張追蹤
                Issue，附上未結數量及來源連結。原工作維持不變。
              </p>
            )}
            <Button disabled={busy} onClick={() => dispatch(flow, preview, request)}>
              {preview ? '開始預覽' : '確認正式執行'}
            </Button>{' '}
            <Link {...link({ flow: flow.id })}>取消</Link>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {flow.canRun && (
              <Button
                nativeButton={false}
                render={<Link {...link({ mode: 'dispatch', flow: flow.id })} />}
              >
                Run workflow
              </Button>
            )}
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link {...link({ mode: 'edit', flow: flow.id })} />}
            >
              Edit
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                flow.nextEnabled !== null &&
                void submit({
                  action: 'toggle',
                  id: flow.id,
                  generation: flow.generation,
                  active: flow.nextEnabled,
                })
              }
            >
              {flow.enabled ? 'Disable workflow' : 'Enable workflow'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={historyLoading}
              onClick={() => void toggleHistory()}
            >
              {historyLoading ? '讀取中…' : history !== null ? '收合版本歷史' : '版本歷史'}
            </Button>
          </div>
        ))}
      {!canWrite && (
        <Button
          type="button"
          variant="outline"
          disabled={historyLoading}
          onClick={() => void toggleHistory()}
        >
          {historyLoading ? '讀取中…' : history !== null ? '收合版本歷史' : '版本歷史'}
        </Button>
      )}
      {historyError && (
        <p role="alert" className="text-sm text-destructive">
          {historyError}
        </p>
      )}
      {history !== null && (
        <ol className="divide-y rounded-lg border text-sm">
          {history.map((item) => (
            <li key={item.revision} className="space-y-1 p-3">
              <p className="font-medium">
                v{item.revision} · {item.name}
              </p>
              <p className="text-muted-foreground">
                {item.target} · 手動{item.closed ? '、Milestone closed' : ''}
                {item.labels.length ? ' · ' + item.labels.join('、') : ''}
              </p>
              {item.people.length > 0 && (
                <p className="text-muted-foreground">
                  負責人：{item.people.map((person) => person.label).join('、')}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Main Repository Actions view rendering workflows, independent grant status, and persisted run history. */
export function Workflows({ data, owner, repo, search, send, go, reload }: Props) {
  const { flows, runs, canWrite } = data
  const { mode } = search
  const flow = flows.find((item) => item.id === search.flow)
  const run = runs.find((item) => item.id === search.run)
  const [initialVersion] = useState(mode === 'edit' ? flow?.generation : flow?.revision)
  const editing = mode === 'edit' ? flow : undefined

  const [preview, setPreview] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [request, setRequest] = useState('')
  const [runFilter, setRunFilter] = useState<RunFilter>('all')
  const [runQuery, setRunQuery] = useState('')

  const normalizedQuery = runQuery.trim().toLowerCase()
  const visibleRuns = runs.filter((item) => {
    if (flow && item.workflowId !== flow.id) return false
    if (runFilter === 'active' && item.status !== 'queued' && item.status !== 'in_progress')
      return false
    if (runFilter === 'success' && item.conclusion !== 'success') return false
    if (runFilter === 'failure' && item.conclusion !== 'failure') return false
    if (runFilter === 'needs_reconciliation' && item.status !== 'needs_reconciliation') return false
    if (runFilter === 'manual' && item.event) return false
    if (runFilter === 'event' && !item.event) return false
    if (normalizedQuery) {
      const haystack = ['#' + item.number, item.flow.name, item.actor, item.reason ?? '']
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(normalizedQuery)) return false
    }
    return true
  })

  const link = (next: Selection) => ({
    to: '/$owner/$repo/actions' as const,
    params: { owner, repo },
    search: next,
  })

  async function submit(command: WorkflowCommand) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const answer = await send(command)
      if (answer.error) {
        setError(answer.error)
        return
      }
      await go(answer.runId ? { run: answer.runId } : { flow: answer.id })
    } catch {
      setError('無法確認結果，請重試或重新載入。')
    } finally {
      setBusy(false)
    }
  }

  function dispatch(target: Pick<Flow, 'id' | 'revision'>, read: boolean, key: string) {
    const requestId = key || crypto.randomUUID()
    setRequest(requestId)
    void submit({ action: 'run', id: target.id, revision: target.revision, preview: read, requestId })
  }

  const invalid =
    ((mode === 'edit' || mode === 'dispatch') &&
      initialVersion !== (mode === 'edit' ? flow?.generation : flow?.revision)) ||
    (search.flow && !flow) ||
    (search.run && !run) ||
    (mode === 'dispatch' && !flow?.canRun) ||
    (mode && !canWrite) ||
    ((mode === 'edit' || mode === 'dispatch') && !flow)

  return (
    <div className="mx-auto max-w-3xl space-y-4 break-words px-3 py-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">
          <Link {...link({})}>Actions</Link>
        </h1>
        {canWrite && flows.length > 0 && !mode && !run && (
          <Button nativeButton={false} render={<Link {...link({ mode: 'new' })} />}>
            New workflow
          </Button>
        )}
      </header>
      {!canWrite && <p>{data.archived ? '已封存' : '唯讀'} · 僅能檢視工作流程及紀錄</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
          <Button variant="outline" onClick={reload}>
            重新載入
          </Button>
        </p>
      )}
      {invalid ? (
        <p role="alert">找不到此項目或沒有操作權限。</p>
      ) : run ? (
        <>
          <Link {...link({ flow: run.workflowId })}>← {run.flow.name}</Link>
          <RunSummary run={run} owner={owner} repo={repo} busy={busy} submit={submit} />
          {!run.conclusion && (
            <>
              <Button onClick={reload}>重新整理</Button>
              {run.canResume && (
                <Button disabled={busy} onClick={() => dispatch(run.flow, run.preview, run.id)}>
                  繼續原請求
                </Button>
              )}
            </>
          )}
        </>
      ) : mode === 'configure' || editing ? (
        <WorkflowForm
          data={data}
          owner={owner}
          repo={repo}
          editing={editing}
          busy={busy}
          link={link}
          send={send}
          setBusy={setBusy}
          setError={setError}
          submit={submit}
        />
      ) : mode === 'new' || (!flows.length && canWrite) ? (
        <section className={cardClass}>
          <h2 className="font-bold">Choose a workflow</h2>
          <h3>{TEMPLATE_TITLE}</h3>
          <p>手動或在關閉時檢查指定里程碑。若仍有未結工作，正式執行最多建立一張追蹤單。</p>
          <p className="text-sm text-muted-foreground">
            需 Write · 預覽 issues: read · 正式 issues: write
          </p>
          <Button nativeButton={false} render={<Link {...link({ mode: 'configure' })} />}>
            Configure
          </Button>
        </section>
      ) : !flows.length ? (
        <p>尚無工作流程。</p>
      ) : (
        <>
          <h2 className="font-semibold">Workflows</h2>
          <nav className="divide-y rounded-xl border">
            <Link className={rowClass} {...link({})}>
              All workflows
            </Link>
            {flows.map((item) => (
              <Link key={item.id} className={rowClass} {...link({ flow: item.id })}>
                <span className={flow === item ? 'font-bold' : ''}>{item.name}</span>
                <span>{item.enabled ? 'Enabled' : 'Disabled'}</span>
              </Link>
            ))}
          </nav>
          {flow && (
            <WorkflowDetail
              flow={flow}
              owner={owner}
              repo={repo}
              canWrite={canWrite}
              mode={mode}
              busy={busy}
              preview={preview}
              request={request}
              setPreview={setPreview}
              setRequest={setRequest}
              link={link}
              send={send}
              submit={submit}
              dispatch={dispatch}
            />
          )}
          <h2 className="font-semibold">Workflow runs</h2>
          {runs.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {filterOptions.map((option) => (
                  <Button
                    key={option.id}
                    type="button"
                    size="sm"
                    variant={runFilter === option.id ? 'default' : 'outline'}
                    aria-pressed={runFilter === option.id}
                    onClick={() => setRunFilter(option.id)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              <Input
                aria-label="搜尋執行紀錄"
                placeholder="搜尋 #編號、流程名稱、觸發者或原因"
                value={runQuery}
                onChange={(e) => setRunQuery(e.target.value)}
              />
            </div>
          )}
          {!visibleRuns.length ? (
            <p>{runs.length ? '沒有符合條件的執行紀錄。' : '尚無執行紀錄。'}</p>
          ) : (
            <div className="divide-y rounded-xl border">
              {visibleRuns.map((item) => {
                const duration = formatDuration(item.started, item.ended)
                return (
                  <Link className={rowClass} key={item.id} {...link({ run: item.id })}>
                    <span>
                      #{item.number} · {item.flow.name} · v{item.flow.revision}
                      {item.attempt > 1 ? ' · Attempt ' + item.attempt : ''}
                      <br />
                      {item.event ? 'Milestone closed' : item.preview ? '預覽' : '正式執行'} ·{' '}
                      {new Date(item.started).toLocaleString()}
                      {duration ? ' · ' + duration : ''}
                    </span>
                    <span
                      className={
                        item.conclusion === 'failure'
                          ? 'text-destructive'
                          : item.status === 'needs_reconciliation'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-muted-foreground'
                      }
                    >
                      {item.conclusion ?? item.status}
                    </span>
                  </Link>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
