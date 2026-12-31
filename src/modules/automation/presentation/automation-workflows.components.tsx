import { useQuery, useQueryClient } from '@tanstack/react-query'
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
const RUN_HISTORY_LIMIT = 50
const ACTIVE_POLL_INTERVAL_MS = 4000
const cardClass = 'space-y-3 rounded-xl border bg-card p-4'
const rowClass =
  'flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted'

const approvalLabels: Record<Flow['approvalStatus'], string> = {
  none: '未批准自動寫入',
  active: '已批准自動寫入',
  needs_reapproval: '儲存庫已轉移，需重新批准',
  blocked: '批准者目前無權執行',
}

const runStatusLabels: Record<Run['status'], string> = {
  queued: '排隊中',
  in_progress: '執行中',
  needs_reconciliation: '待人工對帳',
  completed: '已完成',
}

const conclusionLabels: Record<NonNullable<Run['conclusion']>, string> = {
  success: '成功',
  failure: '失敗',
}

const stepIdLabels: Record<Run['steps'][number]['id'], string> = {
  inspect: '檢查里程碑',
  track: '建立追蹤單',
  summary: '記錄摘要',
}

const stepActionLabels: Record<Run['steps'][number]['action'], string> = {
  'issues/list@v1': '讀取未結議題',
  'issues/create@v1': '建立追蹤議題',
  'summary/record@v1': '寫入結果摘要',
}

const stepStatusLabels: Record<Run['steps'][number]['status'], string> = {
  pending: '等待中',
  running: '執行中',
  completed: '已完成',
  skipped: '已略過',
  failed: '失敗',
  uncertain: '結果未確認',
}

const errorKindLabels: Record<NonNullable<Run['errorKind']>, string> = {
  retryable: '暫時性錯誤，可稍後重試',
  terminal: '無法繼續',
  uncertain: '結果未確認，須人工對帳',
}

const runFilters = {
  all: () => true,
  active: (run: Run) => run.status === 'queued' || run.status === 'in_progress',
  success: (run: Run) => run.conclusion === 'success',
  failure: (run: Run) => run.conclusion === 'failure',
  needs_reconciliation: (run: Run) => run.status === 'needs_reconciliation',
  manual: (run: Run) => !run.event,
  event: (run: Run) => !!run.event,
}
type RunFilter = keyof typeof runFilters
const filterOptions: ReadonlyArray<{ id: RunFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'active', label: '進行中' },
  { id: 'success', label: '成功' },
  { id: 'failure', label: '失敗' },
  { id: 'needs_reconciliation', label: '待對帳' },
  { id: 'manual', label: '手動' },
  { id: 'event', label: '事件' },
]

function runStateLabel(run: Pick<Run, 'status' | 'conclusion'>): string {
  return run.conclusion ? conclusionLabels[run.conclusion] : runStatusLabels[run.status]
}

function formatDuration(startedAt: number | null, endedAt: number | null): string | null {
  if (startedAt === null || endedAt === null || endedAt < startedAt) return null
  const ms = endedAt - startedAt
  if (ms < 1000) return ms + ' 毫秒'
  const seconds = Math.floor(ms / 1000)
  if (seconds < 60) return seconds + ' 秒'
  const minutes = Math.floor(seconds / 60)
  return minutes + ' 分 ' + (seconds % 60) + ' 秒'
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
      <div className="flex flex-wrap gap-3 text-sm">
        <Link className="text-primary underline" to="/$owner/$repo/issues" params={{ owner, repo }}>
          前往議題列表查核
        </Link>
        <Link
          className="text-primary underline"
          to="/$owner/$repo/milestones"
          params={{ owner, repo }}
        >
          前往里程碑查核
        </Link>
      </div>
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
  hasSourceRun,
  link,
  submit,
}: {
  run: Run
  owner: string
  repo: string
  busy: boolean
  hasSourceRun: boolean
  link: (next: Selection) => {
    to: '/$owner/$repo/actions'
    params: { owner: string; repo: string }
    search: Selection
  }
  submit: (command: WorkflowCommand) => Promise<void>
}) {
  const [confirmingRerun, setConfirmingRerun] = useState(false)
  const result = run.result
  const summary = persistedSummary(run)
  const headingState = runStateLabel(run)
  const duration = formatDuration(run.started, run.ended)

  return (
    <section className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">
          執行 #{run.number} · {headingState}
          {run.attempt > 1 ? ' · 第 ' + run.attempt + ' 次嘗試' : ''}
          {duration ? ' · ' + duration : ''}
        </h2>
        {run.canRerun && !confirmingRerun && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (run.event) {
                setConfirmingRerun(true)
              } else {
                void submit({
                  action: 'rerun',
                  sourceRunId: run.id,
                  requestId: crypto.randomUUID(),
                })
              }
            }}
          >
            重跑此流程
          </Button>
        )}
      </div>
      {confirmingRerun && (
        <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
          <p>
            此次重跑將改由你本人手動執行，並沿用原流程版本（v{run.flow.revision}
            ），不會沿用先前的自動授權批准。
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmingRerun(false)
                void submit({
                  action: 'rerun',
                  sourceRunId: run.id,
                  requestId: crypto.randomUUID(),
                })
              }}
            >
              確認手動重跑
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setConfirmingRerun(false)}
            >
              取消
            </Button>
          </div>
        </div>
      )}
      <p>
        {run.flow.name} · 第 {run.flow.revision} 版 ·{' '}
        <Link
          className="text-primary underline"
          to="/$owner/$repo/milestones"
          params={{ owner, repo }}
        >
          {run.flow.target}
        </Link>
      </p>
      <p className="text-sm text-muted-foreground">
        {run.event ? '由里程碑關閉事件自動觸發 · 觸發者 ' : '手動執行 · '}
        {run.actor} · {new Date(run.started).toLocaleString()} · {run.preview ? '預覽' : '正式執行'}
      </p>
      {run.rerunOf && (
        <p className="text-sm text-muted-foreground">
          {hasSourceRun ? (
            <Link className="text-primary underline" {...link({ run: run.rerunOf })}>
              查看前一次失敗紀錄
            </Link>
          ) : (
            '重跑自前一次失敗紀錄（超出最近 50 筆顯示範圍）'
          )}
        </p>
      )}
      {run.event && run.flow.approver && (
        <p className="text-sm text-muted-foreground">授權批准者：{run.flow.approver}</p>
      )}
      <p className="break-all text-sm">
        預定負責人 · {run.flow.people.map((person) => person.label).join('、') || '未指定'}
      </p>
      {run.status === 'needs_reconciliation' && (
        <p role="alert" className="text-sm text-amber-600 dark:text-amber-400">
          {run.reason ?? '寫入結果尚未確認，請先對帳再決定是否重試。'}
        </p>
      )}
      {run.status !== 'needs_reconciliation' && run.reason && (
        <p role="alert" className="text-sm text-destructive">
          {run.reason}
        </p>
      )}
      {run.canReconcile && (
        <ReconcilePanel run={run} owner={owner} repo={repo} busy={busy} submit={submit} />
      )}
      {(run.conclusion || run.status === 'needs_reconciliation') && (
        <>
          <h3 className="font-semibold">執行摘要</h3>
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
            <summary className="cursor-pointer py-3 text-sm font-medium">
              步驟紀錄 · {headingState}
              {duration ? ' · ' + duration : ''}
            </summary>
            <ol className="space-y-2 text-sm">
              {run.steps.map((step) => {
                const stepDuration = formatDuration(step.startedAt, step.endedAt)
                return (
                  <li key={step.id}>
                    {stepIdLabels[step.id]}（{stepActionLabels[step.action]}）·{' '}
                    {stepStatusLabels[step.status]}
                    {step.errorKind ? '（' + errorKindLabels[step.errorKind] + '）' : ''}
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
        {editing ? '編輯流程' : '設定流程'} · {owner}/{repo}
      </h2>
      <label className="block">
        名稱
        <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block">
        目標里程碑
        <NativeSelect required value={milestone} onChange={(e) => setMilestone(e.target.value)}>
          <NativeSelectOption value="">選取里程碑</NativeSelectOption>
          {data.milestones.map((item) => (
            <NativeSelectOption key={item.id} value={item.id}>
              #{item.number} {item.title}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      {!data.milestones.length && (
        <p className="text-sm text-muted-foreground">
          目前尚無里程碑，請先前往{' '}
          <Link
            className="text-primary underline"
            to="/$owner/$repo/milestones"
            params={{ owner, repo }}
          >
            里程碑管理
          </Link>{' '}
          建立。
        </p>
      )}
      <fieldset className="space-y-2">
        <legend>觸發條件</legend>
        <p className="text-sm text-muted-foreground">手動執行（預設啟用）</p>
        <Button
          type="button"
          variant={closed ? 'default' : 'outline'}
          aria-pressed={closed}
          onClick={() => setClosed(!closed)}
        >
          里程碑關閉時自動執行
        </Button>
        {closed && (
          <p className="text-sm text-muted-foreground">
            儲存後須另行批准此版本，關閉指定里程碑時才會自動建立追蹤單。
          </p>
        )}
      </fieldset>
      <fieldset className="space-y-2">
        <legend>預定負責人 · {people.length}/10</legend>
        {people.length > 0 && (
          <div className="flex flex-wrap gap-2">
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
          </div>
        )}
        <div className="flex gap-2">
          <Input
            aria-label="搜尋負責人"
            placeholder="輸入 @handle 或帳號 ID"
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
        {!data.labels.length && (
          <p className="text-sm text-muted-foreground">
            尚無標籤，可至{' '}
            <Link
              className="text-primary underline"
              to="/$owner/$repo/labels"
              params={{ owner, repo }}
            >
              標籤管理
            </Link>{' '}
            新增。
          </p>
        )}
      </fieldset>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !name.trim() || !milestone || selected.length > 10}>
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
  const [showHistory, toggle] = useState(false)
  const revisions = useQuery({
    queryKey: ['workspace', 'workflow-revisions', owner, repo, flow.id, flow.revision],
    enabled: showHistory,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const answer = await send({ action: 'revisions', id: flow.id })
      if (answer.error || !answer.revisions) throw Error(answer.error ?? '無法讀取版本歷史')
      return answer.revisions
    },
  })
  const approvalText =
    flow.approvalStatus === 'active' || flow.approvalStatus === 'blocked'
      ? approvalLabels[flow.approvalStatus] + (flow.approver ? ' · ' + flow.approver : '')
      : approvalLabels[flow.approvalStatus]

  return (
    <section className={cardClass}>
      <h2 className="font-bold">
        {flow.name} · v{flow.revision}
      </h2>
      <p className="text-sm">
        {owner}/{repo} ·{' '}
        <Link
          className="text-primary underline"
          to="/$owner/$repo/milestones"
          params={{ owner, repo }}
        >
          {flow.target}
        </Link>
        {flow.labels.length ? ' · ' + flow.labels.join('、') : ''}
      </p>
      <p className="text-sm">觸發條件 · 手動{flow.closed ? '、里程碑關閉自動觸發' : ''}</p>
      <p className="break-all text-sm">
        預定負責人 · {flow.people.map((person) => person.label).join('、') || '未指定'}
      </p>
      {flow.closed && (
        <div className="space-y-2">
          <p className="text-sm">{approvalText}</p>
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
              {flow.approvalAction === 'revoke' ? '撤銷自動寫入' : '批准自動建單與指派'}
            </Button>
          )}
        </div>
      )}
      {canWrite &&
        (mode === 'dispatch' && flow.canRun ? (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
            <h3 className="font-semibold">執行流程</h3>
            <label className="block text-sm">
              執行模式
              <NativeSelect
                disabled={busy}
                value={preview ? 'preview' : 'live'}
                onChange={(e) => {
                  setPreview(e.target.value === 'preview')
                  setRequest('')
                }}
              >
                <NativeSelectOption value="preview">預覽（僅檢查，不建單）</NativeSelectOption>
                <NativeSelectOption value="live">正式執行（有未結工作時建單）</NativeSelectOption>
              </NativeSelect>
            </label>
            {!preview && (
              <p className="text-sm text-muted-foreground">
                確認在 {owner}/{repo} 為 {flow.target} 建立最多一張追蹤
                Issue，附上未結數量及來源連結。原工作維持不變。
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={busy} onClick={() => dispatch(flow, preview, request)}>
                {preview ? '開始預覽' : '確認正式執行'}
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link {...link({ flow: flow.id })} />}
              >
                取消
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {flow.canRun && (
              <Button
                nativeButton={false}
                render={<Link {...link({ mode: 'dispatch', flow: flow.id })} />}
              >
                執行流程
              </Button>
            )}
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link {...link({ mode: 'edit', flow: flow.id })} />}
            >
              編輯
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
              {flow.enabled ? '停用流程' : '啟用流程'}
            </Button>
          </div>
        ))}
      {(!canWrite || mode !== 'dispatch' || !flow.canRun) && (
        <Button variant="outline" aria-expanded={showHistory} onClick={() => toggle(!showHistory)}>
          {showHistory ? '收合版本歷史' : '版本歷史'}
        </Button>
      )}
      {showHistory && revisions.isFetching && <p role="status">讀取中…</p>}
      {showHistory && revisions.isError && (
        <p role="alert">
          {revisions.error.message}
          <Button onClick={() => void revisions.refetch()}>重試</Button>
        </p>
      )}
      {showHistory &&
        revisions.data &&
        (revisions.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">尚無歷史版本紀錄。</p>
        ) : (
          <ol className="divide-y rounded-lg border text-sm">
            {revisions.data.map((item) => (
              <li key={item.revision} className="space-y-1 p-3">
                <p className="font-medium">
                  v{item.revision} · {item.name}
                </p>
                <p className="text-muted-foreground">
                  {item.target} · 手動{item.closed ? '、里程碑關閉自動觸發' : ''}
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
        ))}
    </section>
  )
}

/** Main Repository Actions view rendering workflows, independent grant status, and persisted run history. */

function selectionVersion(mode: Selection['mode'], flow?: Flow) {
  return mode === 'edit' ? flow?.generation : flow?.revision
}
function invalidSelection(
  search: Selection,
  flow: Flow | undefined,
  run: Run | undefined,
  canWrite: boolean,
  initial: number | undefined,
) {
  const { mode } = search
  if ((search.flow && !flow) || (search.run && !run) || (mode && !canWrite)) return true
  if (mode !== 'edit' && mode !== 'dispatch') return false
  return !flow || initial !== selectionVersion(mode, flow) || (mode === 'dispatch' && !flow.canRun)
}
export function Workflows({ data, owner, repo, search, send, go, reload }: Props) {
  const { flows, runs, canWrite } = data
  const { mode } = search
  const flow = flows.find((item) => item.id === search.flow)
  const run = runs.find((item) => item.id === search.run)
  const [initialVersion] = useState(selectionVersion(mode, flow))
  const editing = mode === 'edit' ? flow : undefined

  const [preview, setPreview] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [request, setRequest] = useState('')
  const [runFilter, setRunFilter] = useState<RunFilter>('all')
  const [runQuery, setRunQuery] = useState('')

  const isRunActive = run ? runFilters.active(run) : false
  const client = useQueryClient()
  const normalizedQuery = runQuery.trim().toLowerCase()
  const visibleRuns = runs.filter((item) => {
    if (flow && item.workflowId !== flow.id) return false
    if (!runFilters[runFilter](item)) return false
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
      await Promise.all(
        ['actions', 'workflowNames', 'issues', 'issue', 'milestones', 'rel'].map((scope) =>
          client.invalidateQueries({ queryKey: ['workspace', scope, owner, repo] }),
        ),
      )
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
    void submit({
      action: 'run',
      id: target.id,
      revision: target.revision,
      preview: read,
      requestId,
    })
  }

  const invalid = invalidSelection(search, flow, run, canWrite, initialVersion)

  return (
    <div className="mx-auto max-w-3xl space-y-4 break-words px-3 py-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">
          <Link {...link({})}>自動化流程</Link>
        </h1>
        {canWrite && flows.length > 0 && !mode && !run && (
          <Button nativeButton={false} render={<Link {...link({ mode: 'new' })} />}>
            新增流程
          </Button>
        )}
      </header>
      {!canWrite && (
        <p className="text-sm text-muted-foreground">
          {data.archived ? '已封存' : '唯讀'} · 僅能檢視自動化流程及紀錄
        </p>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={reload}>
            重新載入
          </Button>
        </div>
      )}
      {invalid ? (
        <div role="alert" className="space-y-3 rounded-xl border p-4">
          <p>找不到此項目、版本已更新，或目前沒有操作權限。</p>
          <Button variant="outline" nativeButton={false} render={<Link {...link({})} />}>
            返回自動化流程
          </Button>
        </div>
      ) : run ? (
        <>
          <Link
            className="text-sm text-primary hover:underline"
            {...link({ flow: run.workflowId })}
          >
            ← {run.flow.name}
          </Link>
          <RunSummary
            run={run}
            owner={owner}
            repo={repo}
            busy={busy}
            hasSourceRun={!!run.rerunOf && runs.some((item) => item.id === run.rerunOf)}
            link={link}
            submit={submit}
          />
          {!run.conclusion && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={reload}>
                立即更新
              </Button>
              {run.canResume && (
                <Button disabled={busy} onClick={() => dispatch(run.flow, run.preview, run.id)}>
                  繼續原請求
                </Button>
              )}
              {isRunActive && (
                <span className="text-sm text-muted-foreground">進行中，每 4 秒自動更新</span>
              )}
            </div>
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
          <h2 className="font-bold">建立自動化流程</h2>
          <h3 className="font-medium">{TEMPLATE_TITLE}</h3>
          <p className="text-sm">
            手動執行或在里程碑關閉時自動檢查未結工作；若仍有未結工作，正式執行最多建立一張追蹤單。
          </p>
          <p className="text-sm text-muted-foreground">
            需要寫入權限 · 預覽僅讀取議題 · 正式執行會建立追蹤議題
          </p>
          <div className="flex flex-wrap gap-2">
            <Button nativeButton={false} render={<Link {...link({ mode: 'configure' })} />}>
              設定流程
            </Button>
            {flows.length > 0 && (
              <Button variant="outline" nativeButton={false} render={<Link {...link({})} />}>
                取消
              </Button>
            )}
          </div>
        </section>
      ) : !flows.length ? (
        <p className="text-sm text-muted-foreground">尚無自動化流程。</p>
      ) : (
        <>
          <h2 className="font-semibold">流程清單</h2>
          <nav className="divide-y rounded-xl border">
            <Link className={rowClass} {...link({})}>
              <span>全部流程</span>
              <span className="text-muted-foreground">{flows.length} 個</span>
            </Link>
            {flows.map((item) => (
              <Link key={item.id} className={rowClass} {...link({ flow: item.id })}>
                <span className={flow === item ? 'font-bold' : ''}>{item.name}</span>
                <span className="text-muted-foreground">{item.enabled ? '啟用中' : '已停用'}</span>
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
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">執行紀錄</h2>
            {runs.length >= RUN_HISTORY_LIMIT && (
              <span className="text-xs text-muted-foreground">
                僅顯示最近 {RUN_HISTORY_LIMIT} 筆，搜尋與篩選僅作用於此範圍
              </span>
            )}
          </div>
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
            <p className="text-sm text-muted-foreground">
              {runs.length ? '沒有符合條件的執行紀錄。' : '尚無執行紀錄。'}
            </p>
          ) : (
            <div className="divide-y rounded-xl border">
              {visibleRuns.map((item) => {
                const duration = formatDuration(item.started, item.ended)
                return (
                  <Link className={rowClass} key={item.id} {...link({ run: item.id })}>
                    <span>
                      #{item.number} · {item.flow.name} · v{item.flow.revision}
                      {item.attempt > 1 ? ' · 第 ' + item.attempt + ' 次嘗試' : ''}
                      <br />
                      {item.event ? '里程碑關閉觸發' : item.preview ? '預覽' : '正式執行'} ·{' '}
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
                      {runStateLabel(item)}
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

export function useActions(
  owner: string,
  repo: string,
  runId: string | undefined,
  load: () => Promise<ActionsView>,
) {
  return useQuery({
    queryKey: ['workspace', 'actions', owner, repo],
    queryFn: load,
    enabled: typeof window !== 'undefined',
    refetchInterval: (query) => {
      const run = query.state.data?.runs.find((item) => item.id === runId)
      return run && runFilters.active(run) ? ACTIVE_POLL_INTERVAL_MS : false
    },
  })
}
