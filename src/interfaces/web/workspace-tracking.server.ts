import { discussionStore } from '../../modules/discussions/adapters/discussions-discussion.outbound'
import { issueStore } from '../../modules/issues/adapters/issues-issue.outbound'
import type { OutboxWriter } from '../../platform/execution/outbox.contract'
import { withOutboxTransaction } from './notifications.server'
import { workspaceContext } from './workspace-context.server'
import { validateWorkspaceResult } from './workspace-contract'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'
import { repositoryAccess } from './workspace-access.server'
import {
  executeManual,
  pending,
  workflows,
} from '../../modules/automation/application/automation-workflow.services'
import type { ManualAttempt } from '../../modules/automation/application/automation-workflow.services'
import { milestoneTracking } from '../../modules/issues/application/issues-milestone-tracking.services'
import { actionsStore, enqueueClosure, reconcileManual } from './actions.server'
import { enqueueCommittedActivity } from './activity.server'
import {
  repositoryAssigneeEligibility,
  workflowApproval,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { handleDiscussionsWorkspace } from '../../modules/discussions/adapters/discussions-workspace.inbound'
import type { DiscussionActivityEvent } from '../../modules/discussions/domain/discussions-discussion-activity.events'
import { handleIssuesWorkspace } from '../../modules/issues/adapters/issues-workspace.inbound'
import type { IssueActivityEvent } from '../../modules/issues/domain/issues-issue-activity.events'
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

  const pendingIssueEvents: Array<IssueActivityEvent> = []
  const pendingDiscussionEvents: Array<DiscussionActivityEvent> = []
  const emitIssue = (event: IssueActivityEvent) => {
    pendingIssueEvents.push(event)
  }
  const emitDiscussion = (event: DiscussionActivityEvent) => {
    pendingDiscussionEvents.push(event)
  }

  const commitActivity = () =>
    enqueueCommittedActivity(outbox, pendingIssueEvents, pendingDiscussionEvents, now)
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
    const answer = await workflows(
      actions,
      tracking,
      repo,
      actor,
      input,
      now,
      (id) => directory.displayUser(id),
      attempt?.phase ?? 'accept',
      (term) => directory.resolveUserTarget(term),
      approvalCheck(owner, repo.repositoryId),
    )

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
