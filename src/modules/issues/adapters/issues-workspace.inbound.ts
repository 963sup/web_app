import type { Requests } from '../../../shared/primitives/schema'
import type { issuesApi } from '../application/issues-api.dtos'
import type { IssueDetailView, IssueListView } from '../application/issues-workspace.dtos'
import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import { issue } from '../application/issues-issue.commands'
import { issueRelation } from '../application/issues-issue-relation.commands'
import { milestone } from '../application/issues-milestone.commands'

type IssuesWorkspaceInput = Requests<typeof issuesApi>

export async function handleIssuesWorkspace(
  deps: {
    issues: Parameters<typeof issue>[0]
    sequence: SequenceStore
    repoAccess: AnyRepositoryAccess
    directory: UserDirectoryPort
    assigneeEligible: NonNullable<Parameters<typeof issue>[6]>['assigneeEligible']
    onClose?: Parameters<typeof milestone>[5]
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
        ...input,
        kind: resolved.kind,
        ownerId: resolved.targetId,
        name: input.repo,
      },
      now,
      deps.onClose,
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
        ...input,
        kind: resolved.kind,
        ownerId: resolved.targetId,
        ownerHandle: resolved.slug,
        name: input.repo,
        targetKind: targetResolved.kind,
        targetOwnerId: targetResolved.targetId,
        targetOwnerHandle: targetResolved.slug,
        targetRepo: input.targetRepo ?? input.repo,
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
  const issueResult = await issue(
    issues,
    sequence,
    repoAccess,
    actor,
    {
      ...input,
      kind: resolved.kind,
      ownerId: resolved.targetId,
      ownerHandle: resolved.slug,
      name: input.repo,
      assignee: resolvedAssignee,
      assignees: resolvedAssignees,
    },
    now,
    { assigneeEligible, emitActivity, resolveMentions: directory.resolveMentions },
  )
  if (input.action === 'list' && 'items' in issueResult) {
    const list = issueResult
    return {
      ...list,
      items: await Promise.all(
        list.items.map(async (item) => ({
          ...item,
          authorLabel: await directory.displayUser(item.author),
          assigneeEntries: await Promise.all(
            item.assignees.map(async (uid) => ({
              id: uid,
              label: await directory.displayUser(uid),
            })),
          ),
        })),
      ),
    } satisfies IssueListView
  }
  if (input.action === 'view' && 'comments' in issueResult) {
    const view = issueResult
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
    } satisfies IssueDetailView
  }
  return issueResult
}
