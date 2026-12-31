import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { MilestoneTracking } from '../../issues/ports/issues-milestone-tracking.ports'
import { checkGrant } from '../domain/automation-grant.aggregates'
import {
  MILESTONE_WORKFLOW_STEPS,
  checkWorkflow,
  sameDefinition,
} from '../domain/automation-workflow.aggregates'
import type { WorkflowRevision } from '../domain/automation-workflow.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { uuidV4 } from '../../../shared/primitives/values'
import { canWriteRepo, rejectWithAudit } from './automation-execution.services'

/** Command input for creating or editing a workflow definition. */
type PublishWorkflowInput = {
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
type ToggleWorkflowInput = {
  repositoryId: string
  id: string
  generation: number
  active: boolean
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
  if (typeof input.active !== 'boolean') return rejectWithAudit(store, key, actor, now, '無效狀態')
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
