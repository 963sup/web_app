import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import { AutomationError } from '../domain/automation-run.aggregates'
import type { FailureKind } from '../domain/automation-run.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'

/** Execution phase for three-transaction atomic acceptance, progress, and settlement. */
export type WorkflowPhase = 'accept' | 'start' | 'finish'

export type StepId = 'inspect' | 'track'

/** Attempt context passed into each transactional phase of manual execution. */
export type ManualAttempt = Readonly<{
  phase: WorkflowPhase
  actor?: string
  report: (step: StepId) => void
}>

/** Checks whether a transactional phase indicated more execution phases remain. */
export function pending(value: unknown): boolean {
  return !!value && typeof value === 'object' && 'pending' in value && value.pending === true
}

export function rejectWithAudit(
  store: WorkflowStore,
  repoId: string,
  actor: string,
  now: number,
  message: string,
) {
  store.audit(repoId, actor, 'rejected:' + message, now)
  return { error: message }
}

export function canWriteRepo(repo: Awaited<ReturnType<AnyRepositoryAccess>>): boolean {
  return !repo.archived && repo.abilities.write
}

export function classifyError(error: unknown): FailureKind {
  if (error instanceof AutomationError) return error.kind
  if (error instanceof Error) {
    if (
      [
        'Ineligible assignee',
        'Invalid source',
        'Invalid tracking link',
        'Invalid tracking number',
      ].includes(error.message)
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
