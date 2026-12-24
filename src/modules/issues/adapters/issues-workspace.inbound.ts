import type { AnyRepositoryAccess } from '../../collaboration/application/collaboration-repository-access.ports'
import type { UserDirectoryPort } from '../../identity/application/identity-directory.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import { issue } from '../application/issues-issue.commands'
import { issueRelation } from '../application/issues-issue-relation.commands'
import { milestone } from '../application/issues-milestone.commands'

export type IssuesWorkspaceInput = {
  op: 'issue' | 'milestone' | 'issueRelation'
  owner?: string
  repo?: string
  action?: string
  number?: number | string
  title?: string
  body?: string
  description?: string
  labels?: string
  state?: string
  reason?: string
  assignee?: string
  assignees?: ReadonlyArray<string>
  milestoneNumber?: number | string | null
  dueOn?: number | string | null
  targetOwner?: string
  targetRepo?: string
  targetNumber?: number | string
}

export async function handleIssuesWorkspace(
  deps: {
    issues: Parameters<typeof issue>[0]
    sequence: SequenceStore
    repoAccess: AnyRepositoryAccess
    directory: UserDirectoryPort
    assigneeEligible: NonNullable<Parameters<typeof issue>[6]>['assigneeEligible']
    emitActivity: NonNullable<Parameters<typeof issue>[6]>['emitActivity']
  },
  actor: string,
  input: IssuesWorkspaceInput,
  now: number,
) {
  const { issues, sequence, repoAccess, directory, assigneeEligible, emitActivity } = deps
  const resolved = await directory.resolveOwner(input.owner)

  if (input.op === 'milestone') {
    return milestone(
      issues,
      sequence,
      repoAccess,
      {
        action: input.action,
        kind: resolved.kind,
        ownerId: resolved.targetId,
        name: input.repo,
        number: input.number,
        title: input.title,
        description: input.description,
        dueOn: input.dueOn,
        state: input.state,
      },
      now,
    )
  }

  if (input.op === 'issueRelation') {
    const targetResolved = input.targetOwner
      ? await directory.resolveOwner(input.targetOwner)
      : resolved
    return issueRelation(
      issues,
      repoAccess,
      actor,
      {
        action: input.action,
        kind: resolved.kind,
        ownerId: resolved.targetId,
        ownerHandle: resolved.slug,
        name: input.repo,
        number: input.number,
        targetKind: targetResolved.kind,
        targetOwnerId: targetResolved.targetId,
        targetOwnerHandle: targetResolved.slug,
        targetRepo: input.targetRepo ?? input.repo,
        targetNumber: input.targetNumber,
      },
      now,
      emitActivity,
    )
  }

  const resolvedAssignee = input.assignee
    ? await directory.resolveUserTarget(input.assignee)
    : undefined
  const resolvedAssignees = input.assignees
    ? await Promise.all(input.assignees.map((entry) => directory.resolveUserTarget(entry)))
    : undefined
  const mentionedAccountIds =
    input.action === 'create' || input.action === 'comment'
      ? await directory.resolveMentions(input.body)
      : []
  const issueResult = await issue(
    issues,
    sequence,
    repoAccess,
    actor,
    {
      action: input.action,
      kind: resolved.kind,
      ownerId: resolved.targetId,
      ownerHandle: resolved.slug,
      name: input.repo,
      number: input.number,
      title: input.title,
      body: input.body,
      labels: input.labels,
      state: input.state,
      reason: input.reason,
      assignee: resolvedAssignee,
      assignees: resolvedAssignees,
      milestoneNumber: input.milestoneNumber,
      mentionedAccountIds,
    },
    now,
    { assigneeEligible, emitActivity },
  )
  if (input.action === 'view' && 'comments' in issueResult) {
    const view = issueResult as {
      issue: { author: string; assignees: ReadonlyArray<string> } & Record<string, unknown>
      milestone: unknown
      comments: Array<{ id: string; author: string; body: string; createdAt: number }>
      canWrite: boolean
      canComment: boolean
    }
    const assigneeEntries = await Promise.all(
      view.issue.assignees.map(async (uid) => ({
        id: uid,
        label: await directory.displayUser(uid),
      })),
    )
    return {
      ...view,
      issue: {
        ...view.issue,
        authorLabel: await directory.displayUser(view.issue.author),
        assigneeEntries,
      },
      comments: await Promise.all(
        view.comments.map(async (c) => ({
          ...c,
          authorLabel: await directory.displayUser(c.author),
        })),
      ),
    }
  }
  return issueResult
}
