import type { Props, Selection, Submission } from './automation-controls.components'
import { cardClass } from './automation-controls.components'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { WorkflowCommand } from '../application/automation-api.dtos'
import type { ActionsView, Flow, Run } from '../application/automation-workspace.dtos'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { WorkflowDetail, WorkflowForm } from './automation-workflow-form.components'
import { RunSummary, formatDuration, runStateLabel } from './automation-run.components'

export type { Selection } from './automation-controls.components'

const RUN_HISTORY_LIMIT = 50
const ACTIVE_POLL_INTERVAL_MS = 4000
const rowClass =
  'flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted'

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
  const [submission, setSubmission] = useState<Submission>('idle')
  const busy = submission === 'pending'
  const error = typeof submission === 'object' ? submission.error : ''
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
    setSubmission('pending')
    try {
      const answer = await send(command)
      if (answer.error) {
        setSubmission({ error: answer.error })
        return
      }
      await Promise.all(
        ['actions', 'workflowNames', 'issues', 'issue', 'milestones', 'rel'].map((scope) =>
          client.invalidateQueries({ queryKey: ['workspace', scope, owner, repo] }),
        ),
      )
      await go(answer.runId ? { run: answer.runId } : { flow: answer.id })
      setSubmission('idle')
    } catch {
      setSubmission({ error: '無法確認結果，請重試或重新載入。' })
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

  const controls = { owner, repo, link, submit, busy, send }
  const invalid = invalidSelection(search, flow, run, canWrite, initialVersion)

  return (
    <div className="mx-auto max-w-3xl space-y-4 break-words px-3 py-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">自動化流程</h1>
        {canWrite && flows.length > 0 && !mode && !run && !flow && (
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
            {...{ run, owner, repo, busy }}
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
        <WorkflowForm {...controls} {...{ data, editing, setSubmission }} />
      ) : mode === 'new' || (!flows.length && canWrite) ? (
        <section className={cardClass}>
          <h2 className="font-bold">建立自動化流程</h2>
          <p className="text-sm">
            手動檢查里程碑，或在里程碑關閉時自動檢查。若還有未結議題，正式執行最多建立一張追蹤單。
          </p>
          <p className="text-sm text-muted-foreground">預覽只讀取議題。正式執行需要寫入權限。</p>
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
          {flow ? (
            <>
              <Link
                className="inline-flex min-h-10 items-center text-sm text-primary"
                {...link({})}
              >
                ← 全部流程
              </Link>
              <WorkflowDetail
                {...controls}
                {...{ flow, canWrite, mode, preview, request, setPreview, setRequest, dispatch }}
              />
            </>
          ) : (
            <nav aria-label="流程清單" className="divide-y rounded-xl border">
              {flows.map((item) => (
                <Link key={item.id} className={rowClass} {...link({ flow: item.id })}>
                  <span>{item.name}</span>
                  <span className="text-muted-foreground">
                    {item.enabled ? '啟用中' : '已停用'}
                  </span>
                </Link>
              ))}
            </nav>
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
