import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { Run } from '../domain/automation-run.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { uuidV4 } from '../../../shared/primitives/values'
import { buildFailedSteps } from './automation-registry.services'
import { canWriteRepo, rejectWithAudit } from './automation-execution.services'

/** Command input for manually resolving a run stuck in `needs_reconciliation`. */
type ReconcileRunInput = {
  repositoryId: string
  runId: string
  resolution: 'confirm_failure' | 'confirm_success'
  note?: string
  issueNumber?: number
}

/**
 * Manually settles a run stuck in `needs_reconciliation` after an operator verifies
 * whether side effects committed. Never permits blind retries or reopening settled runs.
 */
export async function reconcileRun(
  store: WorkflowStore,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  input: ReconcileRunInput,
  now: number,
) {
  const key = repo.repositoryId
  if (input.repositoryId !== key || !canWriteRepo(repo))
    return rejectWithAudit(store, key, actor, now, '沒有寫入權限或儲存庫已封存')

  const runId = uuidV4(input.runId)
  const run = await store.run(key, runId)
  if (!run) return rejectWithAudit(store, key, actor, now, '找不到執行紀錄')
  if (run.status !== 'needs_reconciliation')
    return rejectWithAudit(store, key, actor, now, '此執行狀態無須對帳')

  const note = (input.note ?? '').trim()
  if (note.length > 240) return rejectWithAudit(store, key, actor, now, '對帳備註過長')

  const target = {
    id: run.workflowId,
    revision: run.revision.revision,
    generation: run.generation,
  }

  if (input.resolution === 'confirm_failure') {
    const reason = note || '已人工對帳確認未完成寫入'
    const failedStep = run.failure ?? 'track'
    store.put(key, {
      ...run,
      status: 'completed',
      ended: now,
      conclusion: 'failure',
      failure: failedStep,
      errorKind: 'terminal',
      reason,
      result: null,
      steps: buildFailedSteps(run.steps, failedStep, 'terminal', reason, now),
    })
    store.audit(key, actor, 'reconcile:confirm_failure', now, target, runId)
    return { runId }
  }

  if (input.issueNumber !== undefined) {
    if (
      typeof input.issueNumber !== 'number' ||
      !Number.isSafeInteger(input.issueNumber) ||
      input.issueNumber < 1
    ) {
      return rejectWithAudit(store, key, actor, now, '無效的追蹤單編號')
    }
  }

  const issueNumber = run.preview ? null : (input.issueNumber ?? null)
  const result: Run['result'] =
    issueNumber !== null
      ? { outcome: 'existing', count: 1, number: issueNumber }
      : { outcome: 'clear', count: 0, number: null }
  const summary =
    note || (issueNumber !== null ? '已人工對帳確認追蹤單 #' + issueNumber : '已人工對帳確認完成')
  const updatedSteps = run.steps.map((step) => {
    if (step.status === 'uncertain') {
      return { ...step, status: 'completed' as const, endedAt: now, errorKind: null, summary }
    }
    if (step.id === 'summary') {
      return {
        ...step,
        status: 'completed' as const,
        startedAt: step.startedAt ?? now,
        endedAt: now,
        errorKind: null,
        summary,
      }
    }
    return step
  })

  store.put(key, {
    ...run,
    status: 'completed',
    ended: now,
    conclusion: 'success',
    failure: null,
    errorKind: null,
    reason: note || null,
    result,
    steps: updatedSteps,
  })
  store.audit(key, actor, 'reconcile:confirm_success', now, target, runId, issueNumber)
  return { runId }
}
