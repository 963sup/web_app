import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import { checkGrant } from '../domain/automation-grant.aggregates'
import type { Grant } from '../domain/automation-grant.aggregates'
import {
  AutomationError,
  initialSteps,
} from '../domain/automation-run.aggregates'
import type { FailureKind, Run } from '../domain/automation-run.aggregates'
import {
  MILESTONE_WORKFLOW_STEPS,
  checkWorkflow,
  sameDefinition,
  snapshotRevision,
} from '../domain/automation-workflow.aggregates'
import type { WorkflowRevision } from '../domain/automation-workflow.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { uuidV4 } from '../../../shared/primitives/values'
import {
  buildCompletedSteps,
  buildFailedSteps,
  createMilestoneRegistry,
} from './automation-registry.services'
import type { AutomationRegistry } from './automation-registry.services'

/** Execution phase for three-transaction atomic acceptance, progress, and settlement. */
export type WorkflowPhase = 'accept' | 'start' | 'finish'

type StepId = 'inspect' | 'track'

/** Attempt context passed into each transactional phase of manual execution. */
export type ManualAttempt = Readonly<{
  phase: WorkflowPhase
  actor?: string
  report: (step: StepId) => void
}>

/** Command input for creating or editing a workflow definition. */
export type PublishWorkflowInput = {
  action: 'create' | 'edit'
  repositoryId: string
  id?: string
  generation?: number
  name: string
  milestone: string
  selected: Array<string>
  closed?: boolean
  assignees?: ReadonlyArray<string>
}

/** Command input for enabling or disabling a workflow without altering grants. */
export type ToggleWorkflowInput = {
  repositoryId: string
  id: string
  generation: number
  active: boolean
}

/** Command input for issuing or revoking an independent Grant aggregate. */
export type ManageGrantInput = {
  action: 'approve' | 'revoke'
  repositoryId: string
  id: string
  generation: number
}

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

/** Command input for manually resolving a run stuck in `needs_reconciliation`. */
export type ReconcileRunInput = {
  repositoryId: string
  runId: string
  resolution: 'confirm_failure' | 'confirm_success'
  note?: string
  issueNumber?: number
}

/** Normalized milestone closure event payload stored in Transactional Outbox. */
export type Closure = {
  event: string
  repository: string
  milestone: string
  transition: number
  actor: string
  at: number
  kind: 'personal' | 'organization'
  ownerId: string
  ownerHandle: string
  name: string
}

/** Outbox dispatch envelope pinning the workflow revision, generation, and Grant id. */
export type Dispatch = Closure & {
  workflow: string
  revision: number
  generation: number
  grantId: string
}

/** Checks whether a transactional phase indicated more execution phases remain. */
export function pending(value: unknown): boolean {
  return !!value && typeof value === 'object' && 'pending' in value && value.pending === true
}

function rejectWithAudit(
  store: WorkflowStore,
  repoId: string,
  actor: string,
  now: number,
  message: string,
) {
  store.audit(repoId, actor, 'rejected:' + message, now)
  return { error: message }
}

function canWriteRepo(repo: Awaited<ReturnType<AnyRepositoryAccess>>): boolean {
  return !repo.archived && repo.abilities.write
}

function matchesManual(run: Run, actor: string, input: ManualRunInput): boolean {
  return (
    !run.event &&
    run.actor === actor &&
    run.workflowId === input.id &&
    run.rerunOf === null &&
    run.revision.revision === input.revision &&
    run.preview === (input.preview === undefined ? true : input.preview)
  )
}

function matchesRerun(run: Run, actor: string, input: RerunInput): boolean {
  return !run.event && run.actor === actor && run.rerunOf === input.sourceRunId
}

function manualReceiptKey(requestId: string, workflowId: string): string {
  return 'manual:' + requestId + ':' + workflowId
}

function closureReceiptKey(eventId: string, workflowId: string): string {
  return 'milestone.closed:' + eventId + ':' + workflowId
}

function classifyError(error: unknown): FailureKind {
  if (error instanceof AutomationError) return error.kind
  if (error instanceof Error) {
    if (
      ['Ineligible assignee', 'Invalid source', 'Invalid tracking link'].includes(error.message)
    ) {
      return 'terminal'
    }
    const lower = error.message.toLowerCase()
    if (
      lower.includes('aborted') ||
      lower.includes('contention') ||
      lower.includes('unavailable') ||
      lower.includes('deadline')
    ) {
      return 'retryable'
    }
  }
  return 'uncertain'
}

/**
 * Publishes a new workflow revision (create or edit).
 * No-op edits do not bump `revision` or `generation` and do not revoke the active Grant.
 * Effective edits atomically revoke any prior Grant and clear `activeGrantId`.
 */
export async function publishWorkflow(
  store: WorkflowStore,
  tracking: MilestoneTracking,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  input: PublishWorkflowInput,
  now: number,
) {
  const key = repo.repositoryId
  if (input.repositoryId !== key || !canWriteRepo(repo))
    return rejectWithAudit(store, key, actor, now, '沒有寫入權限或儲存庫已封存')

  const isCreate = input.action === 'create'
  const id = isCreate ? crypto.randomUUID() : uuidV4(input.id ?? '')
  const current = isCreate ? undefined : await store.flow(key, id)
  if (!isCreate && (!current || current.generation !== input.generation))
    return rejectWithAudit(store, key, actor, now, '版本已變更，請重新載入')

  const options = await tracking.options()
  const milestone = options.milestones.find((item) => item.id === input.milestone)
  const labels = input.selected
  if (
    !milestone ||
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    input.name.length > 120 ||
    !Array.isArray(labels) ||
    labels.length > 10 ||
    new Set(labels).size !== labels.length ||
    labels.some((label) => !options.labels.includes(label))
  )
    return rejectWithAudit(store, key, actor, now, '請確認名稱、里程碑及標籤')

  if (
    (input.closed !== undefined && typeof input.closed !== 'boolean') ||
    (input.assignees !== undefined && !Array.isArray(input.assignees))
  )
    return rejectWithAudit(store, key, actor, now, '無效設定')

  const assignees = [...new Set(input.assignees ?? [])]
  if (
    assignees.length > 10 ||
    assignees.some((person) => typeof person !== 'string') ||
    (await Promise.all(assignees.map((person) => tracking.eligible(person)))).includes(false)
  )
    return rejectWithAudit(store, key, actor, now, '最多選擇 10 位合資格的負責人')

  const target = '#' + milestone.number + ' ' + milestone.title
  const revisionNumber = (current?.revision ?? 0) + 1
  const definition: WorkflowRevision = {
    id,
    name: input.name.trim(),
    revision: revisionNumber,
    template: 'milestone@1',
    triggers: {
      manual: true,
      event: input.closed ? { kind: 'milestone.closed', milestone: milestone.id, target } : null,
    },
    config: {
      milestone: milestone.id,
      target,
      labels,
      assignees,
    },
    permissions: { issues: 'write' },
    steps: MILESTONE_WORKFLOW_STEPS.map((step) => ({ ...step })),
  }

  const next = checkWorkflow({
    id,
    enabled: current?.enabled ?? true,
    revision: revisionNumber,
    generation: (current?.generation ?? 0) + 1,
    activeGrantId: null,
    definition,
  })

  if (current && sameDefinition(current.definition, next.definition)) return { id }

  if (current?.activeGrantId) {
    const priorGrant = await store.grant(key, current.activeGrantId)
    if (priorGrant && priorGrant.status === 'active') {
      store.saveGrant(
        key,
        checkGrant({
          ...priorGrant,
          status: 'revoked',
          revokedAt: now,
          revokedBy: actor,
        }),
      )
    }
  }

  store.publish(key, next)
  store.audit(key, actor, current ? 'edit' : 'create', now, {
    id,
    revision: next.revision,
    generation: next.generation,
    grantId: current?.activeGrantId ?? undefined,
  })
  return { id }
}

/**
 * Enables or disables a workflow without revoking its independent Grant aggregate.
 * Disabling stops new dispatches; re-enabling does not backfill skipped events.
 */
export async function toggleWorkflow(
  store: WorkflowStore,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  input: ToggleWorkflowInput,
  now: number,
) {
  const key = repo.repositoryId
  if (input.repositoryId !== key || !canWriteRepo(repo))
    return rejectWithAudit(store, key, actor, now, '沒有寫入權限或儲存庫已封存')

  const id = uuidV4(input.id)
  const current = await store.flow(key, id)
  if (!current || current.generation !== input.generation)
    return rejectWithAudit(store, key, actor, now, '版本已變更，請重新載入')
  if (typeof input.active !== 'boolean')
    return rejectWithAudit(store, key, actor, now, '無效狀態')
  if (input.active === current.enabled) return { id }

  const updated = checkWorkflow({
    ...current,
    enabled: input.active,
    generation: current.generation + 1,
  })
  store.update(key, updated)
  store.audit(key, actor, updated.enabled ? 'enable' : 'disable', now, {
    id,
    revision: updated.revision,
    generation: updated.generation,
    grantId: updated.activeGrantId ?? undefined,
  })
  return { id }
}

/**
 * Issues a brand-new independent Grant or revokes the workflow's active Grant.
 * Re-approving after revocation always mints a new Grant UUID so stale runs cannot resume.
 */
export async function manageGrant(
  store: WorkflowStore,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  input: ManageGrantInput,
  now: number,
) {
  const key = repo.repositoryId
  if (input.repositoryId !== key || !canWriteRepo(repo))
    return rejectWithAudit(store, key, actor, now, '沒有寫入權限或儲存庫已封存')

  const id = uuidV4(input.id)
  const current = await store.flow(key, id)
  if (!current || current.generation !== input.generation)
    return rejectWithAudit(store, key, actor, now, '版本已變更，請重新載入')

  const scope = repo.approvalScope
  if (
    !repo.canApproveActions ||
    !scope ||
    !current.definition.triggers.event ||
    (input.action === 'approve' && !current.enabled)
  )
    return rejectWithAudit(store, key, actor, now, '無法批准或撤銷自動寫入')

  const existingGrant = current.activeGrantId
    ? await store.grant(key, current.activeGrantId)
    : undefined

  if (input.action === 'revoke') {
    if (!current.activeGrantId || existingGrant?.status !== 'active') return { id }
    store.saveGrant(
      key,
      checkGrant({
        ...existingGrant,
        status: 'revoked',
        revokedAt: now,
        revokedBy: actor,
      }),
    )
    const updated = checkWorkflow({
      ...current,
      generation: current.generation + 1,
      activeGrantId: null,
    })
    store.update(key, updated)
    store.audit(key, actor, 'revoke', now, {
      id,
      revision: updated.revision,
      generation: updated.generation,
      grantId: existingGrant.id,
    })
    return { id }
  }

  // Idempotent no-op when the exact same approver and scope already hold an active grant.
  if (
    existingGrant &&
    existingGrant.status === 'active' &&
    existingGrant.grantedBy === actor &&
    existingGrant.scope === scope &&
    existingGrant.revision === current.revision
  )
    return { id }

  if (existingGrant && existingGrant.status === 'active') {
    store.saveGrant(
      key,
      checkGrant({
        ...existingGrant,
        status: 'revoked',
        revokedAt: now,
        revokedBy: actor,
      }),
    )
  }

  const nextGrant: Grant = checkGrant({
    id: crypto.randomUUID(),
    workflowId: id,
    revision: current.revision,
    scope,
    grantedBy: actor,
    permissions: { issues: 'write' },
    status: 'active',
    createdAt: now,
    revokedAt: null,
    revokedBy: null,
  })
  store.saveGrant(key, nextGrant)
  const updated = checkWorkflow({
    ...current,
    generation: current.generation + 1,
    activeGrantId: nextGrant.id,
  })
  store.update(key, updated)
  store.audit(key, actor, 'approve', now, {
    id,
    revision: updated.revision,
    generation: updated.generation,
    grantId: nextGrant.id,
  })
  return { id }
}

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

/** Runs the three transactional phases (`accept -> start -> finish`) for an event dispatch. */
export async function executeClosure(transact: (phase: WorkflowPhase) => Promise<boolean>) {
  for (const phase of ['accept', 'start', 'finish'] as const) {
    if (!(await transact(phase))) return
  }
}

/** Matches enabled workflows with an active, currently authorized independent Grant. */
export async function matchClosure(
  store: WorkflowStore,
  event: Closure,
  authorized: (by: string, scope: string) => Promise<boolean>,
): Promise<Array<Dispatch>> {
  const matches: Array<Dispatch> = []
  for (const flow of await store.subscriptions(event.repository, event.milestone)) {
    if (!flow.enabled || !flow.definition.triggers.event || !flow.activeGrantId) continue
    const grant = await store.grant(event.repository, flow.activeGrantId)
    if (
      grant &&
      grant.status === 'active' &&
      grant.workflowId === flow.id &&
      grant.revision === flow.revision &&
      (await authorized(grant.grantedBy, grant.scope))
    ) {
      matches.push({
        ...event,
        workflow: flow.id,
        revision: flow.revision,
        generation: flow.generation,
        grantId: grant.id,
      })
    }
  }
  return matches
}

/**
 * Admits, starts, and settles one event-triggered workflow run pinned to its exact
 * immutable revision and independent Grant aggregate.
 */
export async function deliverClosure(
  store: WorkflowStore,
  dispatch: Dispatch,
  phase: WorkflowPhase,
  now: number,
  resolve: (by: string, scope: string) => Promise<MilestoneTracking | null>,
): Promise<boolean> {
  const key = dispatch.repository
  const workflowId = uuidV4(dispatch.workflow)
  const eventId = uuidV4(dispatch.event)
  const grantId = uuidV4(dispatch.grantId)
  if (
    !Number.isSafeInteger(dispatch.generation) ||
    !Number.isSafeInteger(dispatch.revision) ||
    dispatch.revision < 1 ||
    dispatch.generation < dispatch.revision
  )
    throw Error('Invalid dispatch')

  const receiptKey = closureReceiptKey(eventId, workflowId)
  const prior = await store.receipt(key, receiptKey)
  const run = prior ? await store.run(key, prior.runId) : undefined

  if (
    run &&
    (run.event?.id !== eventId ||
      run.event.transition !== dispatch.transition ||
      run.event.at !== dispatch.at ||
      run.event.grantId !== grantId ||
      run.generation !== dispatch.generation ||
      run.revision.config.milestone !== dispatch.milestone ||
      run.workflowId !== workflowId ||
      run.revision.revision !== dispatch.revision ||
      run.actor !== dispatch.actor)
  )
    throw Error('Invalid receipt')
  if (prior && !run) throw Error('Missing run')
  if (run?.status === 'completed' || run?.status === 'needs_reconciliation') return false

  const flow = await store.flow(key, workflowId)
  const audit = (action: string, runId?: string, issueNumber?: number | null) =>
    store.audit(
      key,
      dispatch.actor,
      action,
      now,
      {
        id: workflowId,
        revision: dispatch.revision,
        generation: dispatch.generation,
        grantId,
      },
      runId,
      issueNumber,
      eventId,
    )

  const stop = (reason: string, stale = false) => {
    if (run) {
      store.put(key, {
        ...run,
        status: 'completed',
        ended: now,
        conclusion: stale ? 'success' : 'failure',
        failure: stale ? null : 'inspect',
        errorKind: stale ? null : 'terminal',
        result: stale ? { outcome: 'expired', count: null, number: null } : null,
        reason,
        steps: stale
          ? buildCompletedSteps(
              run.steps,
              { outcome: 'expired', count: null, number: null },
              false,
              now,
            )
          : buildFailedSteps(run.steps, 'inspect', 'terminal', reason, now),
      })
    }
    audit((run && !stale ? 'failed:' : 'skipped:') + reason, run?.id)
    return false
  }

  if (
    !flow ||
    (!run && (!flow.enabled || flow.generation !== dispatch.generation)) ||
    !flow.definition.triggers.event ||
    flow.activeGrantId !== grantId ||
    flow.revision !== dispatch.revision ||
    flow.definition.config.milestone !== dispatch.milestone
  )
    return stop('版本或授權已變更')

  const grant = await store.grant(key, grantId)
  if (
    !grant ||
    grant.status !== 'active' ||
    grant.workflowId !== workflowId ||
    grant.revision !== dispatch.revision
  )
    return stop('批准已撤銷或失效')

  if (run?.event && (run.event.grantedBy !== grant.grantedBy || run.event.scope !== grant.scope))
    return stop('批准已變更')

  const tracking = await resolve(grant.grantedBy, grant.scope)
  if (!tracking) return stop('批准已失效或儲存庫已封存')

  const registry = createMilestoneRegistry(tracking)
  const freshness = await registry.triggers['milestone.closed'].checkFreshness(
    dispatch.milestone,
    dispatch.transition,
  )
  if (freshness === 'expired') return stop('關閉事件已過期', true)
  if (freshness !== 'current') return stop('來源已失效')

  if (!run) {
    if (phase !== 'accept') throw Error('Missing dispatch')
    const runId = crypto.randomUUID()
    const number = await store.nextRunNumber(key)
    const revision = snapshotRevision(flow.definition)
    store.claim(key, {
      key: receiptKey,
      kind: 'milestone.closed',
      workflowId,
      runId,
      createdAt: now,
    })
    store.put(key, {
      id: runId,
      number,
      workflowId,
      rerunOf: null,
      revision,
      generation: dispatch.generation,
      actor: dispatch.actor,
      event: {
        id: eventId,
        kind: 'milestone.closed',
        transition: dispatch.transition,
        at: dispatch.at,
        grantId: grant.id,
        grantedBy: grant.grantedBy,
        scope: grant.scope,
      },
      preview: false,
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
    })
    audit('trigger:milestone.closed', runId)
    return true
  }

  if (phase === 'start' && run.status === 'queued') {
    store.put(key, {
      ...run,
      status: 'in_progress',
      steps: run.steps.map((s) =>
        s.id === 'inspect' ? { ...s, status: 'running', startedAt: now } : s,
      ),
    })
  }
  if (phase !== 'finish') return true
  if (run.status !== 'in_progress') throw Error('Invalid dispatch state')

  try {
    const result = await registry.actions.inspect.execute({
      milestoneId: run.revision.config.milestone,
      labels: run.revision.config.labels,
      write: true,
      assignees: run.revision.config.assignees,
    })
    store.put(key, {
      ...run,
      status: 'completed',
      ended: now,
      conclusion: 'success',
      failure: null,
      errorKind: null,
      reason: null,
      result,
      steps: buildCompletedSteps(run.steps, result, false, now),
    })
    audit('inspect:success', run.id)
    audit('track:' + result.outcome, run.id, result.number)
    audit('summary:' + result.outcome, run.id, result.number)
  } catch (error) {
    const kind = classifyError(error)
    if (kind === 'retryable') throw error
    if (kind === 'uncertain') {
      const reason = '寫入結果尚未確認，請先對帳'
      store.put(key, {
        ...run,
        status: 'needs_reconciliation',
        ended: null,
        conclusion: null,
        failure: 'track',
        errorKind: 'uncertain',
        reason,
        steps: buildFailedSteps(run.steps, 'track', 'uncertain', reason, now),
      })
      audit('uncertain:track', run.id)
      return false
    }
    const reason =
      error instanceof Error && error.message === 'Ineligible assignee'
        ? '負責人已失去資格'
        : '來源或追蹤關聯失效'
    store.put(key, {
      ...run,
      status: 'completed',
      ended: now,
      conclusion: 'failure',
      failure: 'track',
      errorKind: 'terminal',
      reason,
      steps: buildFailedSteps(run.steps, 'track', 'terminal', reason, now),
    })
    audit('failed:' + reason, run.id)
  }
  return false
}
