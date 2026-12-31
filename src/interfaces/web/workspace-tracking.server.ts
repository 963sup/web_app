import { discussionStore } from '../../modules/discussions/adapters/discussions-discussion.outbound'
import { issueStore } from '../../modules/issues/adapters/issues-issue.outbound'
import { outboxWriter } from '../../infrastructure/firebase/outbox.server'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'
import { repositoryAccess } from './workspace-access.server'
import { workflows } from '../../modules/automation/application/automation-workflow.services'
import type {
  ManualExecution,
  WorkflowPhase,
} from '../../modules/automation/application/automation-workflow.services'
import { milestoneTracking } from '../../modules/issues/application/issues-milestone-tracking.services'
import { actionsStore, enqueueClosure } from './actions.server'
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

export async function dispatchTracking(
  transaction: WorkspaceTransaction,
  { actor, now }: WorkspaceContext,
  input: Extract<
    WorkspaceRequest,
    { op: 'actions' | 'issue' | 'milestone' | 'issueRelation' | 'discussion' }
  >,
  phase: WorkflowPhase,
  context: ManualExecution,
  enqueue: (count: number) => void,
) {
  const { op } = input
  const { repositories, access, enterpriseScope, repoAccess, directory, eligible } =
    repositoryAccess(transaction, actor)
  const sequence = sequenceStore(...transaction)
  const outbox = outboxWriter(...transaction)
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
    enqueue(enqueueCommittedActivity(outbox, pendingIssueEvents, pendingDiscussionEvents, now))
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

    context.step = 'inspect'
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
        context.step = 'track'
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
      phase,
      (term) => directory.resolveUserTarget(term),
      approvalCheck(owner, repo.repositoryId),
    )
    if (phase === 'accept') context.actor = actor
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
          enqueue(
            await enqueueClosure(
              actionsStore(...transaction),
              outbox,
              {
                repository: repoKey,
                milestone,
                transition,
                actor,
                at: now,
                event: crypto.randomUUID(),
                kind: owner.kind,
                ownerId: owner.targetId,
                ownerHandle: owner.slug,
                name: input.repo,
              },
              approvalCheck(owner, repoKey),
            ),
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
