import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'

type Flow = {
  id: string
  version: number
  enabled: boolean
  name: string
  milestone: string
  labels: Array<string>
  target: string
}
type Run = {
  id: string
  actor: string
  flow: Flow
  started: number
  preview: boolean
  status: string
  conclusion: string | null
  failure: string | null
  mine: boolean
  result: null | {
    count: number
    number: number | null
    outcome: 'clear' | 'preview' | 'existing' | 'created' | 'closed'
  }
}
export type ActionsView = {
  repositoryId: string
  archived: boolean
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
  ) => Promise<{ error?: string; id?: string; runId?: string }>
}
const template = '異常自動建立 Issue'
const card = 'space-y-3 rounded-xl border bg-card p-4'
const row =
  'flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted'
function Summary({ run: r, owner, repo }: { run: Run; owner: string; repo: string }) {
  const v = r.result
  const reason = v
    ? {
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
        {r.flow.name} · v{r.flow.version} · {r.flow.target}
      </p>
      <p className="text-sm text-muted-foreground">
        {r.actor} · {new Date(r.started).toLocaleString()} · {r.preview ? '預覽' : '正式執行'}
      </p>
      {r.conclusion && (
        <>
          <h3 className="font-semibold">Job Summary</h3>
          <p>
            {v && '未結 ' + v.count + ' 筆 · '}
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
                inspect · issues/list@v1 · {r.failure === 'inspect' ? 'failure' : 'success'}{' '}
                {v && '未結 ' + v.count + ' 筆'}
              </li>
              <li>
                track · issues/create@v1 ·{' '}
                {r.failure === 'track'
                  ? 'failure'
                  : r.preview || !v || v.outcome === 'clear' || v.outcome === 'closed'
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
  const [initialVersion] = useState(flow?.version)
  const editing = mode === 'edit' ? flow : undefined
  const [name, setName] = useState(editing?.name ?? template)
  const [milestone, setMilestone] = useState(editing?.milestone ?? '')
  const [selected, select] = useState(editing?.labels ?? [])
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
  function dispatch(f: Flow, read: boolean, key: string) {
    const requestId = key || crypto.randomUUID()
    setRequest(requestId)
    void submit({ action: 'run', id: f.id, revision: f.version, preview: read, requestId })
  }
  const invalid =
    ((mode === 'edit' || mode === 'dispatch') && initialVersion !== flow?.version) ||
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
              revision: initialVersion,
              name,
              milestone,
              selected,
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
          <p>手動檢查已關閉的里程碑。若仍有未結工作，正式執行最多建立一張追蹤單。</p>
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
                {flow.name} · v{flow.version}
              </h2>
              <p>
                {owner}/{repo} · {flow.target} · {flow.labels.join('、')}
              </p>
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
                          revision: flow.version,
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
                    {r.flow.name} · v{r.flow.version}
                    <br />
                    {r.preview ? '預覽' : '正式執行'} · {new Date(r.started).toLocaleString()}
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
