import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import { checkGrant } from '../domain/automation-grant.aggregates'
import type { Grant } from '../domain/automation-grant.aggregates'
import { checkWorkflow } from '../domain/automation-workflow.aggregates'
import type { WorkflowStore } from '../domain/automation-workflow.repositories'
import { uuidV4 } from '../../../shared/primitives/values'
import { canWriteRepo, rejectWithAudit } from './automation-execution.services'

/** Command input for issuing or revoking an independent Grant aggregate. */
type ManageGrantInput = {
  action: 'approve' | 'revoke'
  repositoryId: string
  id: string
  generation: number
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
