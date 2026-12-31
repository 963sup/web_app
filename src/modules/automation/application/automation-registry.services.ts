import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import type { RunResult, StepResult } from '../domain/automation-run.aggregates'

/** Static trigger specification decoupling automation orchestration from source module internals. */
export type TriggerSpec<TFreshness extends string = 'current' | 'expired' | 'missing'> = {
  kind: 'milestone.closed'
  checkFreshness: (targetId: string, transition: number) => Promise<TFreshness>
}

/** Static action specification declaring side-effect class, preview support, and executor. */
export type ActionSpec<TInput, TOutput> = {
  id: 'issues/list@v1' | 'issues/create@v1'
  sideEffect: 'read' | 'write'
  supportsPreview: boolean
  execute: (input: TInput) => Promise<TOutput>
}

/** Typed input payload passed to the registered milestone inspection/tracking action. */
export type MilestoneCheckInput = {
  milestoneId: string
  labels: Array<string>
  write: boolean
  assignees: Array<string>
}

/** Bound static registry injected at trusted composition boundaries. */
export type AutomationRegistry = {
  triggers: {
    'milestone.closed': TriggerSpec
  }
  actions: {
    inspect: ActionSpec<MilestoneCheckInput, RunResult>
    eligible: (userId: string) => Promise<boolean>
    options: MilestoneTracking['options']
  }
}

/** Creates the static `milestone@1` trigger and action registry backed by Issues ports. */
export function createMilestoneRegistry(tracking: MilestoneTracking): AutomationRegistry {
  return {
    triggers: {
      'milestone.closed': {
        kind: 'milestone.closed',
        checkFreshness: (targetId, transition) => tracking.current(targetId, transition),
      },
    },
    actions: {
      inspect: {
        id: 'issues/create@v1',
        sideEffect: 'write',
        supportsPreview: true,
        execute: (input) =>
          tracking.inspect(input.milestoneId, input.labels, input.write, input.assignees),
      },
      eligible: (userId) => tracking.eligible(userId),
      options: () => tracking.options(),
    },
  }
}

/** Produces human-readable step outcome summaries stored directly in each Run's step ledger. */
export function describeOutcome(result: RunResult): string {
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
    if (step.id === 'inspect') {
      if (failedStep === 'inspect') {
        return {
          ...step,
          status: stepStatus,
          startedAt: step.startedAt ?? at,
          endedAt: kind === 'uncertain' ? null : at,
          errorKind: kind,
          summary: reason,
        }
      }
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
      if (failedStep === 'track') {
        return {
          ...step,
          status: stepStatus,
          startedAt: step.startedAt ?? at,
          endedAt: kind === 'uncertain' ? null : at,
          errorKind: kind,
          summary: reason,
        }
      }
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
