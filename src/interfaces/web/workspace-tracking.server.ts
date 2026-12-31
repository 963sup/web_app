import { discussionStore } from '../../modules/discussions/adapters/discussions-discussion.outbound'
import { issueStore } from '../../modules/issues/adapters/issues-issue.outbound'
import type { OutboxWriter } from '../../platform/execution/outbox.contract'
import { withOutboxTransaction } from './notifications.server'
import { workspaceContext } from './workspace-context.server'
import { validateWorkspaceResult } from './workspace-contract'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'
import { repositoryAccess } from './workspace-access.server'
import {
  findAssigneeCandidate,
  listWorkflowNames,
  listWorkflowRevisions,
  listWorkflowsView,
} from '../../modules/automation/application/automation-workflow.queries'
import {
  dispatchManual,
  dispatchRerun,
  executeManual,
  executeRerun,
  manageGrant,
  pending,
  publishWorkflow,
  reconcileRun,
  toggleWorkflow,
} from '../../modules/automation/application/automation-workflow.services'
import type { ManualAttempt } from '../../modules/automation/application/automation-workflow.services'
import { milestoneTracking } from '../../modules/issues/application/issues-milestone-tracking.services'
import { actionsStore, enqueueClosure, reconcileManual } from './actions.server'
import { transactionActivity } from './activity.server'
import {
  repositoryAssigneeEligibility,
  workflowApproval,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { handleDiscussionsWorkspace } from '../../modules/discussions/adapters/discussions-workspace.inbound'
import { handleIssuesWorkspace } from '../../modules/issues/adapters/issues-workspace.inbound'
import type { WorkspaceRequest } from './workspace-contract'
import type { WorkspaceContext, WorkspaceTransaction } from './workspace-context.server'

type TrackingRequest = Extract<
  WorkspaceRequest,
  { op: 'actions' | 'issue' | 'milestone' | 'issueRelation' | 'discussion' }
>

export async function dispatchTracking(key: string, input: TrackingRequest) {
  const closureId =
    input.op === 'milestone' && input.action === 'state' && input.state === 'closed'
      ? crypto.randomUUID()
      : undefined
  function transact(attempt?: ManualAttempt) {
    const now = Date.now()
    return withOutboxTransaction(now, async (db, tx, outbox) => {
      attempt?.report('inspect')
      const transaction: WorkspaceTransaction = [db, tx]
      const session = await workspaceContext(key, now, transaction)
      if (attempt?.actor !== undefined && session.actor !== attempt.actor) throw Error('Denied')
      const result = await track(transaction, session, input, outbox, closureId, attempt)
      if (!attempt || attempt.phase === 'finish' || !pending(result))
        validateWorkspaceResult(input, result)
      return { actor: session.actor, result }
    })
  }
  if (input.op === 'actions' && input.action === 'run')
    return validateWorkspaceResult(input, await executeManual(input, transact, reconcileManual))
  if (input.op === 'actions' && input.action === 'rerun')
    return validateWorkspaceResult(input, await executeRerun(input, transact, reconcileManual))
  return (await transact()).result
}

async function track(
  transaction: WorkspaceTransaction,
  { actor, now }: WorkspaceContext,
  input: TrackingRequest,
  outbox: OutboxWriter,
  closureId: string | undefined,
  attempt?: ManualAttempt,
) {
  const { op } = input
  const { repositories, access, enterpriseScope, repoAccess, directory, eligible } =
    repositoryAccess(transaction, actor)
  const sequence = sequenceStore(...transaction)

  const assigneeEligible = repositoryAssigneeEligibility(
    repositories,
    access,
    enterpriseScope,
    eligible,
  )

  const { emitIssue, emitDiscussion, commitActivity } = transactionActivity(outbox, now)
  const approvalCheck = (
    owner: { kind: 'personal' | 'organization'; targetId: string },
    repoKey: string,
  ) => {
    const resolve = workflowApproval(repositories, access, enterpriseScope, eligible, {
      kind: owner.kind,
      ownerId: owner.targetId,
      name: input.repo,
      repository: repoKey,
    })
    return async (by: string, scope: string) => !!(await resolve(by, scope))
  }

  if (op === 'actions') {
    const issues = issueStore(...transaction)
    const actions = actionsStore(...transaction)

    const owner = await directory.resolveOwner(input.owner)
    const target = {
      kind: owner.kind,
      ownerId: owner.targetId,
      ownerHandle: owner.slug,
      name: input.repo,
    }
    const repo = await repoAccess(target.kind, target.ownerId, target.name)
    const tracking = milestoneTracking(
      issues,
      sequence,
      repoAccess,
      actor,
      target,
      now,
      {
        assigneeEligible,
        emitActivity: emitIssue,
      },
      () => {
        attempt?.report('track')
      },
    )

    let answer: unknown
    switch (input.action) {
      case 'names':
        answer = await listWorkflowNames(actions, repo.repositoryId)
        break
      case 'revisions':
        answer = await listWorkflowRevisions(actions, repo.repositoryId, input.id, (id) =>
          directory.displayUser(id),
        )
        break
      case 'list':
        answer = await listWorkflowsView(
          actions,
          tracking,
          repo,
          actor,
          (id) => directory.displayUser(id),
          approvalCheck(owner, repo.repositoryId),
        )
        break
      case 'candidate':
        answer = await findAssigneeCandidate(
          tracking,
          input.term,
          (term) => directory.resolveUserTarget(term),
          (id) => directory.displayUser(id),
        )
        break
      case 'create':
      case 'edit':
        answer = await publishWorkflow(actions, tracking, repo, actor, input, now)
        break
      case 'toggle':
        answer = await toggleWorkflow(actions, repo, actor, input, now)
        break
      case 'approve':
      case 'revoke':
        answer = await manageGrant(actions, repo, actor, input, now)
        break
      case 'run':
        answer = await dispatchManual(
          actions,
          tracking,
          repo,
          actor,
          input,
          now,
          attempt?.phase ?? 'accept',
        )
        break
      case 'rerun':
        answer = await dispatchRerun(
          actions,
          tracking,
          repo,
          actor,
          input,
          now,
          attempt?.phase ?? 'accept',
        )
        break
      case 'reconcile':
        answer = await reconcileRun(actions, repo, actor, input, now)
        break
    }

    commitActivity()
    return answer
  }

  let response: unknown
  if (op !== 'discussion') {
    response = await handleIssuesWorkspace(
      {
        issues: issueStore(...transaction),
        sequence,
        repoAccess,
        directory,
        assigneeEligible,
        onClose: async (repoKey, milestone, transition) => {
          const owner = await directory.resolveOwner(input.owner)
          if (!closureId) throw Error('Unexpected closure')
          await enqueueClosure(
            actionsStore(...transaction),
            outbox,
            {
              repository: repoKey,
              milestone,
              transition,
              actor,
              at: now,
              event: closureId,
              kind: owner.kind,
              ownerId: owner.targetId,
              ownerHandle: owner.slug,
              name: input.repo,
            },
            approvalCheck(owner, repoKey),
          )
        },
        emitActivity: emitIssue,
      },
      actor,
      input,
      now,
    )
  } else {
    response = await handleDiscussionsWorkspace(
      {
        discussions: discussionStore(...transaction),
        sequence,
        repoAccess,
        directory,
        emitActivity: emitDiscussion,
      },
      actor,
      input,
      now,
    )
  }
  commitActivity()
  return response
}
