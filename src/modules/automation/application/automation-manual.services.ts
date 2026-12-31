import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import { initialSteps } from '../domain/automation-run.aggregates'
import type { Run } from '../domain/automation-run.aggregates'
import { snapshotRevision } from '../domain/automation-workflow.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { uuidV4 } from '../../../shared/primitives/values'
import {
  buildCompletedSteps,
  buildFailedSteps,
  createMilestoneRegistry,
} from './automation-registry.services'
import type { AutomationRegistry } from './automation-registry.services'
import { canWriteRepo, rejectWithAudit } from './automation-execution.services'
import type { WorkflowPhase } from './automation-execution.services'

/** Command input for dispatching or resuming a manual workflow run. */
export type ManualRunInput = {
  repositoryId: string
  id: string
  revision: number
  requestId: string
  preview?: boolean
}

/** Command input for re-running a failed run on its pinned immutable revision. */
export type RerunInput = {
  repositoryId: string
  sourceRunId: string
  requestId: string
}

export function matchesManual(run: Run, actor: string, input: ManualRunInput): boolean {
  return (
    !run.event &&
    run.actor === actor &&
    run.workflowId === input.id &&
    run.rerunOf === null &&
    run.revision.revision === input.revision &&
    run.preview === (input.preview === undefined ? true : input.preview)
  )
}

export function matchesRerun(run: Run, actor: string, input: RerunInput): boolean {
  return !run.event && run.actor === actor && run.rerunOf === input.sourceRunId
}

function manualReceiptKey(requestId: string, workflowId: string): string {
  return 'manual:' + requestId + ':' + workflowId
}

async function advanceExistingManual(
  store: WorkflowStore,
  registry: AutomationRegistry,
  key: string,
  actor: string,
  canWrite: boolean,
  existing: Run,
  now: number,
  phase: WorkflowPhase,
) {
  if (existing.status === 'completed') return { runId: existing.id }
  if (existing.status === 'needs_reconciliation')
    return rejectWithAudit(store, key, actor, now, '此執行結果待對帳，禁止直接重試')

  const target = {
    id: existing.workflowId,
    revision: existing.revision.revision,
    generation: existing.generation,
  }
  if (!canWrite) {
    const reason = '沒有寫入權限或儲存庫已封存'
    store.put(key, {
      ...existing,
      status: 'completed',
      ended: now,
      conclusion: 'failure',
      failure: 'inspect',
      errorKind: 'terminal',
      reason,
      steps: buildFailedSteps(existing.steps, 'inspect', 'terminal', reason, now),
    })
    store.audit(key, actor, 'failed:permission', now, target, existing.id)
    return { error: reason }
  }
  if (phase === 'accept') return { pending: true }
  if (phase === 'start') {
    if (existing.status === 'queued') {
      store.put(key, {
        ...existing,
        status: 'in_progress',
        steps: existing.steps.map((s) =>
          s.id === 'inspect' ? { ...s, status: 'running', startedAt: now } : s,
        ),
      })
    }
    return { pending: true }
  }
  if (existing.status !== 'in_progress')
    return rejectWithAudit(store, key, actor, now, '執行狀態已變更')

  const invalidAssignees =
    existing.preview &&
    (
      await Promise.all(
        existing.revision.config.assignees.map((assignee) => registry.actions.eligible(assignee)),
      )
    ).includes(false)

  const result = await registry.actions.inspect.execute({
    milestoneId: existing.revision.config.milestone,
    labels: existing.revision.config.labels,
    write: !existing.preview,
    assignees: existing.revision.config.assignees,
  })

  store.audit(key, actor, 'inspect:success', now, target, existing.id)
  store.audit(
    key,
    actor,
    'track:' + (existing.preview ? 'preview' : result.outcome),
    now,
    target,
    existing.id,
    result.number,
  )
  store.put(key, {
    ...existing,
    status: 'completed',
    ended: now,
    conclusion: 'success',
    failure: null,
    errorKind: null,
    reason: invalidAssignees ? '有負責人已失去資格' : null,
    result,
    steps: buildCompletedSteps(existing.steps, result, existing.preview, now),
  })
  store.audit(key, actor, 'summary:' + result.outcome, now, target, existing.id, result.number)
  return { runId: existing.id }
}

/** Runs one transactional phase (`accept`, `start`, or `finish`) of a manual workflow run. */
export async function dispatchManual(
  store: WorkflowStore,
  tracking: MilestoneTracking,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  input: ManualRunInput,
  now: number,
  phase: WorkflowPhase,
  registry: AutomationRegistry = createMilestoneRegistry(tracking),
) {
  const key = repo.repositoryId
  const canWrite = canWriteRepo(repo)
  if (input.repositoryId !== key)
    return rejectWithAudit(store, key, actor, now, '沒有寫入權限或儲存庫已封存')

  const id = uuidV4(input.id)
  const requestId = uuidV4(input.requestId)
  const preview = input.preview === undefined ? true : input.preview

  const existing = await store.run(key, requestId)
  if (existing) {
    if (!matchesManual(existing, actor, input))
      return rejectWithAudit(store, key, actor, now, '請求識別衝突')
    return advanceExistingManual(store, registry, key, actor, canWrite, existing, now, phase)
  }

  if (!canWrite) return rejectWithAudit(store, key, actor, now, '沒有寫入權限或儲存庫已封存')
  if (phase !== 'accept' || typeof preview !== 'boolean')
    return rejectWithAudit(store, key, actor, now, '無效執行參數')

  const current = await store.flow(key, id)
  if (!current || current.revision !== input.revision)
    return rejectWithAudit(store, key, actor, now, '版本已變更，請重新載入')
  if (!current.enabled) return rejectWithAudit(store, key, actor, now, '工作流程已停用')

  const number = await store.nextRunNumber(key)
  const revision = snapshotRevision(current.definition)
  const run: Run = {
    id: requestId,
    number,
    workflowId: id,
    rerunOf: null,
    revision,
    generation: current.generation,
    actor,
    preview,
    attempt: 1,
    started: now,
    ended: null,
    status: 'queued',
    conclusion: null,
    failure: null,
    errorKind: null,
    reason: null,
    result: null,
    steps: initialSteps(revision),
  }
  store.claim(key, {
    key: manualReceiptKey(requestId, id),
    kind: 'manual',
    workflowId: id,
    runId: requestId,
    createdAt: now,
  })
  store.put(key, run)
  store.audit(key, actor, 'dispatch', now, current, requestId)
  return { pending: true }
}

/**
 * Runs one transactional phase of re-running a failed run.
 * Pins the source run's immutable revision snapshot, increments `attempt`, assigns a new
 * `run_number`, and always attributes execution to the current authenticated actor (never
 * reusing a stale or revoked Grant).
 */
export async function dispatchRerun(
  store: WorkflowStore,
  tracking: MilestoneTracking,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  input: RerunInput,
  now: number,
  phase: WorkflowPhase,
  registry: AutomationRegistry = createMilestoneRegistry(tracking),
) {
  const key = repo.repositoryId
  const canWrite = canWriteRepo(repo)
  if (input.repositoryId !== key)
    return rejectWithAudit(store, key, actor, now, '沒有寫入權限或儲存庫已封存')

  const sourceRunId = uuidV4(input.sourceRunId)
  const requestId = uuidV4(input.requestId)
  if (sourceRunId === requestId) return rejectWithAudit(store, key, actor, now, '請求識別衝突')

  const existing = await store.run(key, requestId)
  if (existing) {
    if (!matchesRerun(existing, actor, input))
      return rejectWithAudit(store, key, actor, now, '請求識別衝突')
    return advanceExistingManual(store, registry, key, actor, canWrite, existing, now, phase)
  }

  if (!canWrite) return rejectWithAudit(store, key, actor, now, '沒有寫入權限或儲存庫已封存')
  if (phase !== 'accept') return rejectWithAudit(store, key, actor, now, '無效執行參數')

  const source = await store.run(key, sourceRunId)
  if (!source) return rejectWithAudit(store, key, actor, now, '找不到原執行紀錄')
  if (source.status === 'needs_reconciliation')
    return rejectWithAudit(store, key, actor, now, '此執行結果待對帳，禁止直接重跑')
  if (source.status !== 'completed' || source.conclusion !== 'failure')
    return rejectWithAudit(store, key, actor, now, '僅能重跑已失敗的執行紀錄')

  const number = await store.nextRunNumber(key)
  const revision = snapshotRevision(source.revision)
  const run: Run = {
    id: requestId,
    number,
    workflowId: source.workflowId,
    rerunOf: source.id,
    revision,
    generation: source.generation,
    actor,
    preview: source.preview,
    attempt: source.attempt + 1,
    started: now,
    ended: null,
    status: 'queued',
    conclusion: null,
    failure: null,
    errorKind: null,
    reason: null,
    result: null,
    steps: initialSteps(revision),
  }
  store.claim(key, {
    key: manualReceiptKey(requestId, source.workflowId),
    kind: 'manual',
    workflowId: source.workflowId,
    runId: requestId,
    createdAt: now,
  })
  store.put(key, run)
  store.audit(
    key,
    actor,
    'rerun',
    now,
    { id: source.workflowId, revision: revision.revision, generation: source.generation },
    requestId,
  )
  return { pending: true }
}
