import type { Run } from '../application/automation-workspace.dtos'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ConfirmAction } from '@/interfaces/shadcn/sheet'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { cardClass } from './automation-controls.components'
import type { Controls, WorkflowControls } from './automation-controls.components'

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

export function runStateLabel(run: Pick<Run, 'status' | 'conclusion'>): string {
  return run.conclusion ? conclusionLabels[run.conclusion] : runStatusLabels[run.status]
}

export function formatDuration(startedAt: number | null, endedAt: number | null): string | null {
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

function ReconcilePanel({ run, owner, repo, busy, submit }: Controls & { run: Run }) {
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

export function RunSummary({
  run,
  owner,
  repo,
  busy,
  hasSourceRun,
  link,
  submit,
}: Controls & Pick<WorkflowControls, 'link'> & { run: Run; hasSourceRun: boolean }) {
  const rerun = () =>
    void submit({ action: 'rerun', sourceRunId: run.id, requestId: crypto.randomUUID() })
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
        {run.canRerun &&
          (run.event ? (
            <ConfirmAction
              label="重跑此流程"
              accept="確認手動重跑"
              subject={`你將以自己的權限手動執行 v${run.flow.revision}，不沿用原本的自動寫入授權。`}
              confirm={rerun}
              disabled={busy}
            />
          ) : (
            <Button variant="outline" disabled={busy} onClick={rerun}>
              重跑此流程
            </Button>
          ))}
      </div>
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
      {run.canReconcile && <ReconcilePanel {...{ run, owner, repo, busy, submit }} />}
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
