import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import { initialSteps } from '../domain/automation-run.aggregates'
import { snapshotRevision } from '../domain/automation-workflow.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { uuidV4 } from '../../../shared/primitives/values'
import {
  buildCompletedSteps,
  buildFailedSteps,
  createMilestoneRegistry,
} from './automation-registry.services'
import { classifyError } from './automation-execution.services'
import type { WorkflowPhase } from './automation-execution.services'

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

function closureReceiptKey(eventId: string, workflowId: string): string {
  return 'milestone.closed:' + eventId + ':' + workflowId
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

  const priorRun = async () => {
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
    return { receiptKey, run }
  }
  const { receiptKey, run } = await priorRun()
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
