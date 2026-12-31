import { uuidV4 } from '../../../shared/primitives/values'
import { checkRevision } from './automation-workflow.aggregates'
import type { WorkflowRevision } from './automation-workflow.aggregates'

/** Three-way error taxonomy separating retryable, terminal, and uncertain side effects. */
export type FailureKind = 'retryable' | 'terminal' | 'uncertain'

/** Lifecycle status of an automation run attempt. */
type RunStatus = 'queued' | 'in_progress' | 'needs_reconciliation' | 'completed'

/** Lifecycle status of an individual persisted step execution record. */
type StepStatus = 'pending' | 'running' | 'completed' | 'skipped' | 'failed' | 'uncertain'

/** Structured outcome emitted by the milestone check pipeline. */
export type RunResult =
  | { outcome: 'expired'; count: null; number: null }
  | {
      count: number
      number: number | null
      outcome: 'clear' | 'preview' | 'existing' | 'closed' | 'created'
    }

/** Persisted step execution record stored inside a {@link Run}. */
export type StepResult = {
  id: 'inspect' | 'track' | 'summary'
  action: 'issues/list@v1' | 'issues/create@v1' | 'summary/record@v1'
  status: StepStatus
  startedAt: number | null
  endedAt: number | null
  errorKind: FailureKind | null
  summary: string | null
}

/** Event context pinned when an event-triggered run is admitted. */
type RunEventContext = {
  id: string
  kind: 'milestone.closed'
  transition: number
  at: number
  grantId: string
  grantedBy: string
  scope: string
}

/** Idempotency receipt guaranteeing each trigger is admitted at most once per workflow. */
export type TriggerReceipt = {
  key: string
  kind: 'manual' | 'milestone.closed'
  workflowId: string
  runId: string
  createdAt: number
}

/**
 * Immutable-by-revision execution ledger for one manual or event-triggered run.
 * Holds persisted {@link StepResult} records instead of reconstructing logs from outcomes.
 */
export type Run = {
  id: string
  number: number
  workflowId: string
  rerunOf: string | null
  revision: WorkflowRevision
  generation: number
  event?: RunEventContext
  actor: string
  preview: boolean
  attempt: number
  started: number
  ended: number | null
  status: RunStatus
  conclusion: null | 'success' | 'failure'
  failure: null | 'inspect' | 'track'
  errorKind: null | FailureKind
  reason: string | null
  result: RunResult | null
  steps: Array<StepResult>
}

/** Error wrapper explicitly classifying whether an automation failure may be retried. */
export class AutomationError extends Error {
  readonly kind: FailureKind
  readonly code: string

  constructor(kind: FailureKind, code: string, message: string) {
    super(message)
    this.name = 'AutomationError'
    this.kind = kind
    this.code = code
  }
}

/** Builds the initial persisted step ledger from a workflow revision's declared steps. */
export function initialSteps(revision: WorkflowRevision): Array<StepResult> {
  return revision.steps.map((step) => ({
    id: step.id,
    action: step.action,
    status: 'pending',
    startedAt: null,
    endedAt: null,
    errorKind: null,
    summary: null,
  }))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Validates a {@link TriggerReceipt} record read from storage. */
export function checkReceipt(value: unknown): TriggerReceipt {
  if (
    !isRecord(value) ||
    typeof value.key !== 'string' ||
    !value.key ||
    (value.kind !== 'manual' && value.kind !== 'milestone.closed') ||
    typeof value.workflowId !== 'string' ||
    typeof value.runId !== 'string' ||
    typeof value.createdAt !== 'number' ||
    !Number.isSafeInteger(value.createdAt)
  )
    throw Error('Invalid receipt')
  uuidV4(value.workflowId)
  uuidV4(value.runId)
  return value as TriggerReceipt
}

function checkStep(step: unknown) {
  const validIds = new Set(['inspect', 'track', 'summary'])
  const validActions = new Set(['issues/list@v1', 'issues/create@v1', 'summary/record@v1'])
  const validStatuses = new Set([
    'pending',
    'running',
    'completed',
    'skipped',
    'failed',
    'uncertain',
  ])
  if (
    !isRecord(step) ||
    typeof step.id !== 'string' ||
    typeof step.action !== 'string' ||
    typeof step.status !== 'string' ||
    !validIds.has(step.id) ||
    !validActions.has(step.action) ||
    !validStatuses.has(step.status) ||
    (step.startedAt !== null &&
      (typeof step.startedAt !== 'number' || !Number.isSafeInteger(step.startedAt))) ||
    (step.endedAt !== null &&
      (typeof step.endedAt !== 'number' || !Number.isSafeInteger(step.endedAt))) ||
    (step.errorKind !== null &&
      (typeof step.errorKind !== 'string' ||
        !['retryable', 'terminal', 'uncertain'].includes(step.errorKind))) ||
    (step.summary !== null && typeof step.summary !== 'string')
  )
    throw Error('Invalid run step')
}

function checkTrigger(value: Record<string, unknown>) {
  if ('event' in value && !value.event) throw Error('Invalid milestone event')
  if (value.event !== undefined) {
    if (!isRecord(value.event)) throw Error('Invalid milestone event')
    const event = value.event
    if (
      typeof event.id !== 'string' ||
      typeof event.grantId !== 'string' ||
      typeof event.grantedBy !== 'string' ||
      event.kind !== 'milestone.closed' ||
      value.preview !== false ||
      typeof event.scope !== 'string' ||
      !event.scope ||
      typeof event.at !== 'number' ||
      !Number.isSafeInteger(event.at) ||
      typeof event.transition !== 'number' ||
      !Number.isSafeInteger(event.transition) ||
      event.transition < 1
    )
      throw Error('Invalid milestone event')
    uuidV4(event.id)
    uuidV4(event.grantId)
    uuidV4(event.grantedBy)
  }
}
function checkCompletion(value: Record<string, unknown>) {
  if (typeof value.ended !== 'number' || !Number.isSafeInteger(value.ended))
    throw Error('Invalid run end')
  if (value.conclusion === 'failure') {
    if (
      typeof value.failure !== 'string' ||
      !['inspect', 'track'].includes(value.failure) ||
      value.result !== null ||
      (value.errorKind !== 'terminal' && value.errorKind !== 'retryable')
    )
      throw Error('Invalid failed run')
    return
  }
  if (!isRecord(value.result)) throw Error('Invalid run result')
  const result = value.result
  if (result.outcome === 'expired') {
    if (
      !value.event ||
      value.conclusion !== 'success' ||
      value.failure !== null ||
      value.errorKind !== null ||
      result.count !== null ||
      result.number !== null
    )
      throw Error('Invalid skipped event')
    return
  }
  if (
    value.conclusion !== 'success' ||
    value.failure !== null ||
    value.errorKind !== null ||
    typeof result.count !== 'number' ||
    !Number.isSafeInteger(result.count) ||
    result.count < 0 ||
    typeof result.outcome !== 'string' ||
    !['clear', 'preview', 'existing', 'closed', 'created'].includes(result.outcome) ||
    (result.outcome !== 'clear' && !result.count) ||
    (result.outcome === 'preview' && !value.preview) ||
    (result.outcome === 'created' && value.preview)
  )
    throw Error('Invalid run result')
  if (
    ['created', 'closed', 'existing'].includes(result.outcome)
      ? typeof result.number !== 'number' ||
        !Number.isSafeInteger(result.number) ||
        result.number < 1
      : result.number !== null
  )
    throw Error('Invalid run link')
}
/** Validates all persisted invariants on a {@link Run} aggregate. */
export function checkRun(value: unknown): Run {
  if (!isRecord(value)) throw Error('Invalid run')
  const revision = checkRevision(value.revision)
  if (value.workflowId !== revision.id) throw Error('Invalid run workflow link')
  checkTrigger(value)
  if (typeof value.id !== 'string' || typeof value.actor !== 'string') throw Error('Invalid run')
  uuidV4(value.id)
  uuidV4(value.actor)
  if (
    typeof value.number !== 'number' ||
    !Number.isSafeInteger(value.number) ||
    value.number < 1 ||
    (value.rerunOf !== null && typeof value.rerunOf !== 'string') ||
    typeof value.generation !== 'number' ||
    !Number.isSafeInteger(value.generation) ||
    value.generation < revision.revision ||
    typeof value.attempt !== 'number' ||
    !Number.isSafeInteger(value.attempt) ||
    value.attempt < 1 ||
    (value.rerunOf === null ? value.attempt !== 1 : value.attempt < 2) ||
    typeof value.preview !== 'boolean' ||
    typeof value.started !== 'number' ||
    !Number.isSafeInteger(value.started) ||
    !Array.isArray(value.steps) ||
    value.steps.length === 0 ||
    (value.reason !== null && typeof value.reason !== 'string')
  )
    throw Error('Invalid run')
  if (typeof value.rerunOf === 'string') {
    uuidV4(value.rerunOf)
    if (value.rerunOf === value.id) throw Error('Invalid rerun lineage')
  }
  value.steps.forEach(checkStep)

  if (value.status === 'completed') {
    checkCompletion(value)
  } else if (value.status === 'needs_reconciliation') {
    if (
      value.conclusion !== null ||
      value.result !== null ||
      value.ended !== null ||
      value.errorKind !== 'uncertain' ||
      typeof value.failure !== 'string' ||
      !['inspect', 'track'].includes(value.failure)
    )
      throw Error('Invalid reconciliation state')
  } else if (
    (value.status !== 'queued' && value.status !== 'in_progress') ||
    value.conclusion !== null ||
    value.result !== null ||
    value.ended !== null ||
    value.failure !== null ||
    value.errorKind !== null
  ) {
    throw Error('Invalid run progress')
  }
  return value as Run
}
