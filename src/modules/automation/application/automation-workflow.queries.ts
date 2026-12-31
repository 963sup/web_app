import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import { uuidV4 } from '../../../shared/primitives/values'
import type { Grant } from '../domain/automation-grant.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import type { ActionsView, Flow, RevisionItem } from './automation-workspace.dtos'

const DEFAULT_RUN_LIMIT = 50

/** Memoizes user display name lookups across flows, grants, and runs within one query. */
function createDisplayCache(display: (id: string) => Promise<string>) {
  const cache = new Map<string, Promise<string>>()
  return (id: string) => {
    const existing = cache.get(id)
    if (existing) return existing
    const loaded = display(id)
    cache.set(id, loaded)
    return loaded
  }
}

/** Lists repository workflow names for navigation and quick filters. */
export async function listWorkflowNames(store: WorkflowStore, repositoryId: string) {
  return { flows: await store.names(repositoryId) }
}

/** Lists immutable revision snapshots for one workflow in descending revision order. */
export async function listWorkflowRevisions(
  store: WorkflowStore,
  repositoryId: string,
  workflowId: string,
  display: (id: string) => Promise<string>,
): Promise<{ revisions: Array<RevisionItem> } | { error: string }> {
  let id: string
  try {
    id = uuidV4(workflowId)
  } catch {
    return { error: '找不到工作流程' }
  }
  const flow = await store.flow(repositoryId, id)
  if (!flow) return { error: '找不到工作流程' }
  const getDisplay = createDisplayCache(display)
  const items = await store.revisions(repositoryId, id)
  const revisions = await Promise.all(
    items.map(async (rev) => ({
      revision: rev.revision,
      name: rev.name,
      closed: rev.triggers.event !== null,
      target: rev.config.target,
      labels: rev.config.labels,
      people: await Promise.all(
        rev.config.assignees.map(async (userId) => ({
          id: userId,
          label: await getDisplay(userId),
        })),
      ),
    })),
  )
  return { revisions }
}

/** Searches and verifies a candidate assignee against repository tracking eligibility. */
export async function findAssigneeCandidate(
  tracking: MilestoneTracking,
  term: string,
  resolve: (term: string) => Promise<string>,
  display: (id: string) => Promise<string>,
) {
  try {
    const userId = await resolve(term.trim().replace(/^@/, ''))
    if (await tracking.eligible(userId)) {
      return { person: { id: userId, label: await display(userId) } }
    }
  } catch {
    return { error: '找不到合資格的使用者' }
  }
  return { error: '找不到合資格的使用者' }
}

/** Projects repository workflows, independent grants, options, and bounded run history for UI. */
export async function listWorkflowsView(
  store: WorkflowStore,
  tracking: MilestoneTracking,
  repo: Awaited<ReturnType<AnyRepositoryAccess>>,
  actor: string,
  display: (id: string) => Promise<string>,
  authorized: (by: string, scope: string) => Promise<boolean>,
  runLimit = DEFAULT_RUN_LIMIT,
): Promise<ActionsView> {
  const key = repo.repositoryId
  const canWrite = !repo.archived && repo.abilities.write
  const getDisplay = createDisplayCache(display)
  const [{ flows, runs }, options] = await Promise.all([
    store.list(key, runLimit),
    tracking.options(),
  ])

  const grantIds = [
    ...new Set(flows.map((f) => f.activeGrantId).filter((id): id is string => !!id)),
  ]
  const grantMap = new Map<string, Grant>()
  await Promise.all(
    grantIds.map(async (id) => {
      const grant = await store.grant(key, id)
      if (grant) grantMap.set(id, grant)
    }),
  )

  const resolvePeople = (ids: Array<string>) =>
    Promise.all(ids.map(async (id) => ({ id, label: await getDisplay(id) })))

  const projectFlow = async (flow: (typeof flows)[number]): Promise<Flow> => {
    const { definition } = flow
    const hasEventTrigger = definition.triggers.event !== null
    const grant = flow.activeGrantId ? grantMap.get(flow.activeGrantId) : undefined
    const activeGrant = grant?.status === 'active' ? grant : undefined
    const scopeMatches = !!activeGrant && activeGrant.scope === repo.approvalScope
    const isAuthorized = scopeMatches
      ? await authorized(activeGrant.grantedBy, activeGrant.scope)
      : false

    let approvalStatus: Flow['approvalStatus'] = 'none'
    if (activeGrant) {
      if (!scopeMatches) approvalStatus = 'needs_reapproval'
      else if (!isAuthorized) approvalStatus = 'blocked'
      else approvalStatus = 'active'
    }

    const approvalAction: Flow['approvalAction'] =
      canWrite && repo.canApproveActions && repo.approvalScope && hasEventTrigger
        ? activeGrant
          ? scopeMatches
            ? 'revoke'
            : flow.enabled
              ? 'approve'
              : null
          : flow.enabled
            ? 'approve'
            : null
        : null

    return {
      id: flow.id,
      name: definition.name,
      revision: flow.revision,
      generation: flow.generation,
      enabled: flow.enabled,
      template: definition.template,
      closed: hasEventTrigger,
      approvalStatus,
      approvalAction,
      approver: activeGrant ? await getDisplay(activeGrant.grantedBy) : null,
      canRun: canWrite && flow.enabled,
      nextEnabled: canWrite ? !flow.enabled : null,
      milestone: definition.config.milestone,
      target: definition.config.target,
      labels: definition.config.labels,
      people: await resolvePeople(definition.config.assignees),
    }
  }

  return {
    repositoryId: key,
    canWrite,
    archived: !!repo.archived,
    flows: await Promise.all(flows.map(projectFlow)),
    ...options,
    runs: await Promise.all(
      runs.map(async (run) => {
        const actorLabel = await getDisplay(run.actor)
        return {
          id: run.id,
          number: run.number,
          workflowId: run.workflowId,
          rerunOf: run.rerunOf,
          actor: actorLabel === run.actor ? '使用者' : actorLabel,
          attempt: run.attempt,
          started: run.started,
          ended: run.ended,
          preview: run.preview,
          status: run.status,
          conclusion: run.conclusion,
          failure: run.failure,
          errorKind: run.errorKind,
          reason: run.reason,
          canResume:
            canWrite &&
            !run.event &&
            run.actor === actor &&
            (run.status === 'queued' || run.status === 'in_progress'),
          canRerun: canWrite && run.status === 'completed' && run.conclusion === 'failure',
          canReconcile: canWrite && run.status === 'needs_reconciliation',
          event: run.event ? { id: run.event.id, kind: run.event.kind } : undefined,
          flow: {
            id: run.revision.id,
            name: run.revision.name,
            revision: run.revision.revision,
            closed: run.revision.triggers.event !== null,
            approver: run.event ? await getDisplay(run.event.grantedBy) : null,
            milestone: run.revision.config.milestone,
            target: run.revision.config.target,
            labels: run.revision.config.labels,
            people: await resolvePeople(run.revision.config.assignees),
          },
          result: run.result,
          steps: run.steps,
        }
      }),
    ),
  }
}
