import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'

type Person = { id: string; label: string }
type Flow = {
  closed?: boolean
  needsApproval?: boolean
  approved?: boolean
  blocked?: boolean
  approver?: string
  people?: Array<Person>
  id: string
  revision: number
  generation: number
  enabled: boolean
  name: string
  milestone: string
  labels: Array<string>
  target: string
}
type Run = {
  event?: { id: string }
  reason?: string
  id: string
  actor: string
  flow: Omit<Flow, 'generation' | 'enabled' | 'approved' | 'blocked' | 'needsApproval'>
  started: number
  preview: boolean
  status: string
  conclusion: string | null
  failure: string | null
  mine: boolean
  result: null | {
    count: number | null
    number: number | null
    outcome: 'expired' | 'clear' | 'preview' | 'existing' | 'created' | 'closed'
  }
}
export type ActionsView = {
  repositoryId: string
  archived: boolean
  canApprove?: boolean
  canWrite: boolean
  flows: Array<Flow>
  runs: Array<Run>
  milestones: Array<{ number: number; title: string; id: string }>
  labels: Array<string>
}
export type Selection = {
  flow?: string
  run?: string
  mode?: 'new' | 'configure' | 'edit' | 'dispatch'
}
type Props = {
  data: ActionsView
  owner: string
  repo: string
  search: Selection
  reload: () => void
  go: (next: Selection) => Promise<void>
  send: (
    command: Record<string, unknown>,
  ) => Promise<{ person?: Person; error?: string; id?: string; runId?: string }>
}
const template = '異常自動建立 Issue'
const card = 'space-y-3 rounded-xl border bg-card p-4'
const row =
  'flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted'
function Summary({ run: r, owner, repo }: { run: Run; owner: string; repo: string }) {
  const v = r.result
  const reason = v
    ? {
        expired: '關閉事件已過期，略過檢查',
        clear: v.count ? '里程碑尚未關閉' : '沒有未結工作',
        preview: '命中異常，預覽不建立追蹤單',
        existing: '已有追蹤單',
        closed: '追蹤單已結案，請人工確認',
        created: '已建立追蹤單',
      }[v.outcome]
    : '無法完成檢查或寫入，請確認權限及來源'
  return (
    <section className={card}>
      <h2 className="font-bold">Summary · {r.conclusion ?? r.status}</h2>
      <p>
        {r.flow.name} · v{r.flow.revision} · {r.flow.target}
      </p>
      <p className="text-sm text-muted-foreground">
        {r.event ? 'Milestone closed · Actions Bot · 觸發者 ' : '手動 · '}
        {r.actor} · {new Date(r.started).toLocaleString()} · {r.preview ? '預覽' : '正式執行'}
      </p>
      {r.event && (
        <p>
          批准者 {r.flow.approver} · {r.event.id}
        </p>
      )}
      <p className="break-all">
        預定負責人 · {r.flow.people?.map((p) => p.label).join('、') || '未指定'}
      </p>
      {r.reason && <p role="alert">{r.reason}</p>}
      {r.conclusion && (
        <>
          <h3 className="font-semibold">Job Summary</h3>
          <p>
            {v && v.count !== null && '未結 ' + v.count + ' 筆 · '}
            {reason}{' '}
            {v?.number && (
              <Link
                className="text-primary underline"
                to="/$owner/$repo/issues/$number"
                params={{ owner, repo, number: String(v.number) }}
              >
                Issue #{v.number}
              </Link>
            )}
          </p>
          <details>
            <summary className="cursor-pointer py-3">check · {r.conclusion} · Logs</summary>
            <ol className="space-y-2 text-sm">
              <li>
                inspect · issues/list@v1 ·{' '}
                {v?.outcome === 'expired'
                  ? 'skipped'
                  : r.failure === 'inspect'
                    ? 'failure'
                    : 'success'}{' '}
                {v && v.count !== null && '未結 ' + v.count + ' 筆'}
              </li>
              <li>
                track · issues/create@v1 ·{' '}
                {r.failure === 'track'
                  ? 'failure'
                  : r.preview ||
                      !v ||
                      v.outcome === 'expired' ||
                      v.outcome === 'clear' ||
                      v.outcome === 'closed'
                    ? 'skipped'
                    : 'success'}{' '}
                · {r.preview ? '預覽 · ' : ''}
                {reason}
              </li>
              <li>summary · success · {reason}</li>
            </ol>
          </details>
        </>
      )}
    </section>
  )
}

export function Workflows({ data, owner, repo, search, send, go, reload }: Props) {
  const { flows, runs, canWrite } = data,
    { mode } = search
  const flow = flows.find((f) => f.id === search.flow),
    run = runs.find((r) => r.id === search.run)
  const [initialVersion] = useState(mode === 'edit' ? flow?.generation : flow?.revision)
  const editing = mode === 'edit' ? flow : undefined
  const [name, setName] = useState(editing?.name ?? template)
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
  const [preview, setPreview] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [request, setRequest] = useState('')
  const visible = runs.filter((r) => !flow || r.flow.id === flow.id)
  const link = (next: Selection) => ({
    to: '/$owner/$repo/actions' as const,
    params: { owner, repo },
    search: next,
  })
  async function submit(command: Record<string, unknown>) {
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
  function dispatch(f: Pick<Flow, 'id' | 'revision'>, read: boolean, key: string) {
    const requestId = key || crypto.randomUUID()
    setRequest(requestId)
    void submit({ action: 'run', id: f.id, revision: f.revision, preview: read, requestId })
  }
  const invalid =
    ((mode === 'edit' || mode === 'dispatch') &&
      initialVersion !== (mode === 'edit' ? flow?.generation : flow?.revision)) ||
    (search.flow && !flow) ||
    (search.run && !run) ||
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
          <Link {...link({ flow: run.flow.id })}>← {run.flow.name}</Link>
          <Summary {...{ run, owner, repo }} />
          {!run.conclusion && (
            <>
              <Button onClick={reload}>重新整理</Button>
              {run.mine && canWrite && (
                <Button disabled={busy} onClick={() => dispatch(run.flow, run.preview, run.id)}>
                  繼續原請求
                </Button>
              )}
            </>
          )}
        </>
      ) : mode === 'configure' || editing ? (
        <form
          className={card}
          onSubmit={(e) => {
            e.preventDefault()
            void submit({
              action: editing ? 'edit' : 'create',
              id: editing?.id,
              generation: initialVersion,
              name,
              milestone,
              selected,
              closed,
              assignees: people.map((p) => p.id),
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
              {data.milestones.map((m) => (
                <NativeSelectOption key={m.id} value={m.id}>
                  #{m.number} {m.title}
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
            {people.map((p) => (
              <Button
                type="button"
                key={p.id}
                variant="outline"
                onClick={() => setPeople(people.filter((x) => x.id !== p.id))}
              >
                {p.label} ×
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
                disabled={people.some((p) => p.id === candidate.id) || people.length >= 10}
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
            {[...new Set([...data.labels, ...selected])].map((l) => (
              <Button
                type="button"
                variant={selected.includes(l) ? 'default' : 'outline'}
                aria-pressed={selected.includes(l)}
                key={l}
                onClick={() =>
                  select(selected.includes(l) ? selected.filter((x) => x !== l) : [...selected, l])
                }
              >
                {l}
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
      ) : mode === 'new' || (!flows.length && canWrite) ? (
        <section className={card}>
          <h2 className="font-bold">Choose a workflow</h2>
          <h3>{template}</h3>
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
            <Link className={row} {...link({})}>
              All workflows
            </Link>
            {flows.map((f) => (
              <Link key={f.id} className={row} {...link({ flow: f.id })}>
                <span className={flow === f ? 'font-bold' : ''}>{f.name}</span>
                <span>{f.enabled ? 'Enabled' : 'Disabled'}</span>
              </Link>
            ))}
          </nav>
          {flow && (
            <section className={card}>
              <h2 className="font-bold">
                {flow.name} · v{flow.revision}
              </h2>
              <p>
                {owner}/{repo} · {flow.target} · {flow.labels.join('、')}
              </p>
              <p>Triggers · 手動{flow.closed ? '、Milestone closed' : ''}</p>
              <p className="break-all">
                Assignees · {flow.people?.map((p) => p.label).join('、') || '未指定'}
              </p>
              {flow.closed && (
                <div className="space-y-2">
                  <p>
                    {flow.needsApproval
                      ? '儲存庫已轉移，需重新批准'
                      : flow.blocked
                        ? '批准者目前無權執行 · ' + flow.approver
                        : flow.approved
                          ? '已批准 · ' + flow.approver
                          : '未批准自動寫入'}
                  </p>
                  {data.canApprove && (flow.enabled || flow.approved) && (
                    <Button
                      disabled={busy}
                      variant="outline"
                      onClick={() =>
                        void submit({
                          action: flow.approved ? 'revoke' : 'approve',
                          id: flow.id,
                          generation: flow.generation,
                        })
                      }
                    >
                      {flow.approved ? '撤銷自動寫入' : '批准 Actions Bot 建單與指派'}
                    </Button>
                  )}
                </div>
              )}
              {canWrite &&
                (mode === 'dispatch' && flow.enabled ? (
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
                    {flow.enabled && (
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
                        void submit({
                          action: 'toggle',
                          id: flow.id,
                          generation: flow.generation,
                          active: !flow.enabled,
                        })
                      }
                    >
                      {flow.enabled ? 'Disable workflow' : 'Enable workflow'}
                    </Button>
                  </div>
                ))}
            </section>
          )}
          <h2 className="font-semibold">Workflow runs</h2>
          {!visible.length ? (
            <p>尚無執行紀錄。</p>
          ) : (
            <div className="divide-y rounded-xl border">
              {visible.map((r) => (
                <Link className={row} key={r.id} {...link({ run: r.id })}>
                  <span>
                    {r.flow.name} · v{r.flow.revision}
                    <br />
                    {r.event ? 'Milestone closed' : r.preview ? '預覽' : '正式執行'} ·{' '}
                    {new Date(r.started).toLocaleString()}
                  </span>
                  <span
                    className={
                      r.conclusion === 'failure' ? 'text-destructive' : 'text-muted-foreground'
                    }
                  >
                    {r.conclusion ?? r.status}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
