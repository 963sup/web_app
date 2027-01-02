import type { RunResult, StepResult } from '../domain/automation-run.aggregates'

/** Produces human-readable step outcome summaries stored directly in each Run's step ledger. */
function describeOutcome(result: RunResult): string {
  switch (result.outcome) {
    case 'expired':
      return '關閉事件已過期，略過檢查'
    case 'clear':
      return result.count ? '里程碑尚未關閉' : '沒有未結工作'
    case 'preview':
      return '命中異常，預覽不建立追蹤單'
    case 'existing':
      return '已有追蹤單'
    case 'closed':
      return '追蹤單已結案，請人工確認'
    case 'created':
      return '已建立追蹤單'
  }
}

/** Builds the completed step ledger for a successful or skipped milestone check execution. */
export function buildCompletedSteps(
  base: ReadonlyArray<StepResult>,
  result: RunResult,
  preview: boolean,
  at: number,
): Array<StepResult> {
  const summary = describeOutcome(result)
  const isExpired = result.outcome === 'expired'
  const skippedTrack =
    preview || isExpired || result.outcome === 'clear' || result.outcome === 'closed'
  return base.map((step) => {
    if (step.id === 'inspect') {
      return {
        ...step,
        status: isExpired ? 'skipped' : 'completed',
        startedAt: step.startedAt ?? at,
        endedAt: at,
        errorKind: null,
        summary: result.outcome === 'expired' ? '關閉事件已過期' : '未結 ' + result.count + ' 筆',
      }
    }
    if (step.id === 'track') {
      return {
        ...step,
        status: skippedTrack ? 'skipped' : 'completed',
        startedAt: skippedTrack ? null : (step.startedAt ?? at),
        endedAt: skippedTrack ? null : at,
        errorKind: null,
        summary: preview ? '預覽 · ' + summary : summary,
      }
    }
    return {
      ...step,
      status: 'completed',
      startedAt: at,
      endedAt: at,
      errorKind: null,
      summary,
    }
  })
}

/** Builds the step ledger for a failed or uncertain run attempt. */
export function buildFailedSteps(
  base: ReadonlyArray<StepResult>,
  failedStep: 'inspect' | 'track',
  kind: 'retryable' | 'terminal' | 'uncertain',
  reason: string,
  at: number,
): Array<StepResult> {
  const stepStatus = kind === 'uncertain' ? 'uncertain' : 'failed'
  return base.map((step) => {
    if (step.id === failedStep) {
      return {
        ...step,
        status: stepStatus,
        startedAt: step.startedAt ?? at,
        endedAt: kind === 'uncertain' ? null : at,
        errorKind: kind,
        summary: reason,
      }
    }
    if (step.id === 'inspect') {
      return {
        ...step,
        status: 'completed',
        startedAt: step.startedAt ?? at,
        endedAt: step.endedAt ?? at,
        errorKind: null,
        summary: step.summary ?? '已完成檢查',
      }
    }
    if (step.id === 'track') {
      return {
        ...step,
        status: 'skipped',
        startedAt: null,
        endedAt: null,
        errorKind: null,
        summary: '前序步驟失敗，未執行',
      }
    }
    return {
      ...step,
      status: 'completed',
      startedAt: at,
      endedAt: at,
      errorKind: null,
      summary: reason,
    }
  })
}
