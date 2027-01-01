import { pendingWork } from './time.server'
import { assignmentPay, assignmentPreview, compensations } from '../../modules/compensation/server'
import {
  accessibleRepositories,
  handleCollaborationWorkspace,
  repositoryDiscovery,
  setRepositoryStar,
} from '../../modules/collaboration/server'
import {
  issueLookup,
  issueStore,
  issueWorkQuery,
  openIssueCount,
} from '../../modules/issues/server'
import {
  handleNotificationsWorkspace,
  notificationStore as notificationRepository,
  repositorySubscriptions,
} from '../../modules/notifications/server'
import { handleProjectWorkspace, projectCount, projectStore } from '../../modules/project/server'
import {
  discussionCount,
  discussionStore,
  discussionWorkQuery,
} from '../../modules/discussions/server'
import { positionStore, positions } from '../../modules/workforce/server'
import { documentStore, handleDocumentsWorkspace } from '../../modules/documents/server'
import { affiliatedTeams } from '../../modules/enterprise/server'
import { queryMyWorkFeed } from '../../modules/my-work/server'
import { grantCandidates } from '../../modules/membership/server'
import { teamNames } from '../../modules/organization/server'
import { auditSink } from '../../infrastructure/firebase/audit.server'
import { recordAudit } from '../../platform/audit/record.server'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'
import { repositoryAccess } from './workspace-access.server'
import type { WorkspaceRequest } from './workspace-contract'
import type { WorkspaceContext, WorkspaceTransaction } from './workspace-context.server'

export async function dispatchResources(
  transaction: WorkspaceTransaction,
  { actor, now }: WorkspaceContext,
  input: Extract<
    WorkspaceRequest,
    {
      op:
        | 'myWork'
        | 'star'
        | 'weeklyTrending'
        | 'recommendedRepos'
        | 'stars'
        | 'repo'
        | 'repoProjects'
        | 'project'
        | 'projectField'
        | 'positions'
        | 'documents'
        | 'notification'
        | 'subscription'
    }
  >,
) {
  const { op } = input
  const context = repositoryAccess(transaction, actor)
  const {
    business,
    organizations,
    repositories,
    enterprises,
    access,
    enterpriseScope,
    repoAccess,
    directory,
    eligible,
    ownerHandle,
  } = context

  const accessible = accessibleRepositories(repositories, access, actor, enterpriseScope)
  if (op === 'myWork') {
    return queryMyWorkFeed(
      {
        accessibleRepositories: accessible,
        queryIssues: issueWorkQuery(issueStore(...transaction)),
        queryDiscussions: discussionWorkQuery(discussionStore(...transaction)),
        directory,
      },
      actor,
      input,
    )
  }

  if (op === 'star') {
    return setRepositoryStar({ repositories, directory, repoAccess }, actor, input, now)
  }
  if (op === 'weeklyTrending' || op === 'recommendedRepos' || op === 'stars')
    return repositoryDiscovery(repositories, access, actor, enterpriseScope, op, now, ownerHandle)
  if (op === 'repo') {
    return handleCollaborationWorkspace(
      {
        repositories,
        access,
        enterpriseScope,
        directory,
        members: (org, excluded) =>
          grantCandidates(organizations, org, actor, excluded, eligible, (id) =>
            directory.displayUser(id),
          ),
        subscriptions: (id) =>
          repositorySubscriptions(notificationRepository(...transaction), id, actor),
        openIssues: (id) => openIssueCount(...transaction, id),
        discussionCount: (id) => discussionCount(...transaction, id),
        projectCount: (kind, owner) => projectCount(...transaction, kind, owner),
        organizationTeams: (org) => teamNames(organizations, org),
        enterpriseTeams: (org) => affiliatedTeams(enterprises, org),
      },
      actor,
      input,
    )
  }

  if (op === 'repoProjects' || op === 'project' || op === 'projectField') {
    const projects = projectStore(...transaction)
    const sequence = sequenceStore(...transaction)
    const lookupIssue = issueLookup(issueStore(...transaction), repoAccess)

    return handleProjectWorkspace(
      { projects, sequence, access, repoAccess, lookupIssue, directory },
      actor,
      input,
      now,
    )
  }

  if (op === 'positions') {
    const org = access.scope(input.org)
    const pay = compensations(...transaction)
    const result = await positions(
      {
        rights: await business(org),
        async prepareJoin(team, target, role) {
          // Stage the team write until compensation has finished its transaction reads.
          const teams = organizations.teams(org)
          let commit: (() => void) | undefined
          await organizations.manageTeam(
            {
              member: organizations.member,
              teams: () => ({
                ...teams,
                assign: (entry) => {
                  commit = () => teams.assign(entry)
                },
              }),
            },
            { org, userId: actor, role },
            { team, target, action: 'add' },
            eligible,
          )
          if (!commit) throw Error('Team membership changed')
          return commit
        },
        store: positionStore(...transaction, org, organizations.teams(org)),
        pay: (job, quote) => assignmentPay(pay, actor, job, quote),
        access,
        directory,
        eligible,
        audit(action, id, revision) {
          recordAudit(
            auditSink(...transaction),
            { requestId: crypto.randomUUID(), principal: { userId: actor } },
            {
              id: crypto.randomUUID(),
              channel: 'web',
              scope: { kind: 'organization', id: org },
              action,
              outcome: 'allowed',
              target: {
                kind:
                  action === 'workforce.team' || action === 'organization.team-member-added'
                    ? 'team'
                    : action === 'workforce.position'
                      ? 'position'
                      : 'assignment',
                id,
                revision,
              },
              summary: { revision },
            },
            now,
          )
        },
      },
      actor,
      input,
      now,
    )
    if ('canManage' in result && result.canManage)
      return {
        ...result,
        ...(await assignmentPreview(pay, org, result.catalog, (user) =>
          access.membership(org, user),
        )),
      }
    return result
  }
  if (op === 'documents') {
    const audit = auditSink(...transaction)
    const requestId = crypto.randomUUID()
    return handleDocumentsWorkspace(
      {
        store: documentStore(...transaction),
        access,
        directory,
        writeAudit: (action, organizationId, documentId, version) => {
          recordAudit(
            audit,
            { requestId, principal: { userId: actor } },
            {
              id: crypto.randomUUID(),
              channel: 'web',
              scope: { kind: 'organization', id: organizationId },
              action,
              outcome: 'allowed',
              target: { kind: 'document', id: documentId, revision: version },
              summary: { version },
            },
            now,
          )
        },
      },
      actor,
      input,
      now,
    )
  }

  const result = await handleNotificationsWorkspace(
    { notifications: notificationRepository(...transaction), repoAccess, directory, accessible },
    actor,
    input,
    now,
  )
  if (
    input.op === 'notification' &&
    input.action === 'list' &&
    !input.cursor &&
    !input.term &&
    !input.repositoryId
  )
    return {
      ...result,
      approvals: await pendingWork(
        transaction,
        context,
        actor,
        now,
        await access.organizations(actor),
      ),
    }
  return result
}
