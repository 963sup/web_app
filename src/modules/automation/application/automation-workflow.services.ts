import type { Run } from '../domain/automation-run.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { uuidV4 } from '../../../shared/primitives/values'
import { buildFailedSteps } from './automation-registry.services'
import { matchesManual, matchesRerun } from './automation-manual.services'
import type { ManualRunInput, RerunInput } from './automation-manual.services'
import { classifyError, pending } from './automation-execution.services'
import type { ManualAttempt, StepId } from './automation-execution.services'

async function runThreePhase<T>(
  repositoryId: string,
  requestIdRaw: string,
  matches: (run: Run, actor: string) => boolean,
  transact: (attempt: ManualAttempt) => Promise<{ actor: string; result: T }>,
  reconcile: (
    apply: (store: WorkflowStore) => Promise<{ runId: string }>,
  ) => Promise<{ runId: string }>,
) {
  let step: StepId = 'inspect'
  const report = (value: StepId) => {
    step = value
  }
  const { actor, result: first } = await transact({ phase: 'accept', report })
  if (!pending(first)) return first
  if (!actor) throw Error('Denied')
  const key = repositoryId
  const requestId = uuidV4(requestIdRaw)
  if (!key) throw Error('Denied')

  try {
    const { result: started } = await transact({ phase: 'start', actor, report })
    if (!pending(started)) return started
    return (await transact({ phase: 'finish', actor, report })).result
  } catch (error) {
    const kind = classifyError(error)
    if (kind === 'retryable') throw error
    const now = Date.now()
    return reconcile(async (store) => {
      const run = await store.run(key, requestId)
      if (!run || !matches(run, actor)) throw Error('Denied')
      if (run.status === 'completed') return { runId: run.id }

      const reason =
        kind === 'uncertain'
          ? '寫入結果尚未確認，請先對帳再決定是否重試'
          : step === 'track'
            ? '請確認負責人資格及寫入權限'
            : '請確認版本、權限與來源'

      store.put(key, {
        ...run,
        status: kind === 'uncertain' ? 'needs_reconciliation' : 'completed',
        ended: kind === 'uncertain' ? null : now,
        conclusion: kind === 'uncertain' ? null : 'failure',
        failure: step,
        errorKind: kind,
        reason,
        steps: buildFailedSteps(run.steps, step, kind, reason, now),
      })
      store.audit(
        key,
        actor,
        (kind === 'uncertain' ? 'uncertain:' : 'failed:') + step,
        now,
        { id: run.workflowId, revision: run.revision.revision, generation: run.generation },
        run.id,
      )
      return { runId: run.id }
    })
  }
}

/**
 * Orchestrates manual run execution across `accept -> start -> finish` with three-way errors:
 * - `retryable`: rethrows so caller can retry without falsely marking the run failed.
 * - `terminal`: settles the run as `completed / failure`.
 * - `uncertain`: reconciles first; if still unfinished, marks `needs_reconciliation`.
 */
export function executeManual<T>(
  input: ManualRunInput,
  transact: (attempt: ManualAttempt) => Promise<{ actor: string; result: T }>,
  reconcile: (
    apply: (store: WorkflowStore) => Promise<{ runId: string }>,
  ) => Promise<{ runId: string }>,
) {
  return runThreePhase(
    input.repositoryId,
    input.requestId,
    (run, actor) => matchesManual(run, actor, input),
    transact,
    reconcile,
  )
}

/** Orchestrates re-running a failed run across `accept -> start -> finish`. */
export function executeRerun<T>(
  input: RerunInput,
  transact: (attempt: ManualAttempt) => Promise<{ actor: string; result: T }>,
  reconcile: (
    apply: (store: WorkflowStore) => Promise<{ runId: string }>,
  ) => Promise<{ runId: string }>,
) {
  return runThreePhase(
    input.repositoryId,
    input.requestId,
    (run, actor) => matchesRerun(run, actor, input),
    transact,
    reconcile,
  )
}

export { publishWorkflow, toggleWorkflow } from './automation-definition.services'
export { manageGrant } from './automation-grant.services'
export { reconcileRun } from './automation-reconciliation.services'
export { executeClosure, matchClosure, deliverClosure } from './automation-closure.services'
export type { Closure, Dispatch } from './automation-closure.services'
export { dispatchManual, dispatchRerun } from './automation-manual.services'
export type { ManualRunInput, RerunInput } from './automation-manual.services'
export { pending } from './automation-execution.services'
export type { ManualAttempt } from './automation-execution.services'
