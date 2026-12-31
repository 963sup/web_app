import { salaryBands } from '../../modules/compensation/adapters/compensation-salary-band.outbound'
import { setRepositoryStar } from '../../modules/collaboration/application/collaboration-repository.commands'
import {
  issueLookup,
  issueWorkQuery,
} from '../../modules/issues/application/issues-issue-access.queries'
import { notificationStore as notificationRepository } from '../../modules/notifications/adapters/notifications-notification.outbound'
import { projectCount, projectStore } from '../../modules/project/adapters/project-project.outbound'
import {
  discussionCount,
  discussionStore,
} from '../../modules/discussions/adapters/discussions-discussion.outbound'
import { auditSink } from '../../infrastructure/firebase/audit.server'
import { recordAudit } from '../../platform/audit/record.server'
import { positionStore } from '../../modules/workforce/adapters/workforce-position.outbound'
import { handlePositions } from '../../modules/workforce/adapters/workforce-workspace.inbound'
import { documentStore } from '../../modules/documents/adapters/documents-document.outbound'
import { handleDocumentsWorkspace } from '../../modules/documents/adapters/documents-workspace.inbound'
import { issueStore, openIssueCount } from '../../modules/issues/adapters/issues-issue.outbound'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'
import { repositoryDiscovery } from '../../modules/collaboration/application/collaboration-overview.queries'
import { repositoryAccess } from './workspace-access.server'
import { handleCollaborationWorkspace } from '../../modules/collaboration/adapters/collaboration-workspace.inbound'
import { accessibleRepositories } from '../../modules/collaboration/application/collaboration-repository.queries'
import { discussionWorkQuery } from '../../modules/discussions/application/discussions-discussion-access.queries'
import { affiliatedTeams } from '../../modules/enterprise/application/enterprise-scope.queries'
import { handleMyWorkWorkspace } from '../../modules/my-work/adapters/my-work-workspace.inbound'
import { handleNotificationsWorkspace } from '../../modules/notifications/adapters/notifications-workspace.inbound'
import { repositorySubscriptions } from '../../modules/notifications/application/notifications-notification.queries'
import type { WorkspaceRequest } from './workspace-contract'
import {
  grantCandidates,
  teamNames,
} from '../../modules/organization/application/organization-access.queries'
import { handleProjectWorkspace } from '../../modules/project/adapters/project-workspace.inbound'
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
  const {
    organizations,
    repositories,
    enterprises,
    access,
    enterpriseScope,
    repoAccess,
    directory,
    eligible,
    ownerHandle,
  } = repositoryAccess(transaction, actor)

  if (op === 'myWork') {
    return handleMyWorkWorkspace(
      {
        accessibleRepositories: accessibleRepositories(
          repositories,
          access,
          actor,
          enterpriseScope,
        ),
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
    const result = await handlePositions(
      {
        store: positionStore(...transaction, org),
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
                  action === 'workforce.create-grade' || action === 'workforce.update-grade'
                    ? 'job-grade'
                    : action === 'workforce.create-family' || action === 'workforce.update-family'
                      ? 'job-family'
                      : 'position',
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
    if ('owner' in result && result.owner) {
      const store = salaryBands(...transaction)
      const policy = await store.policy(org)
      const bands = (await store.list(org)).filter((band) => !!band.familyId === policy.family)
      return {
        ...result,
        familyMode: policy.family,
        bands: bands.map(({ jobGradeId, familyId, minimum, midpoint, maximum }) => ({
          ...(familyId ? { familyId } : {}),
          jobGradeId,
          minimum,
          midpoint,
          maximum,
        })),
      }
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

  return handleNotificationsWorkspace(
    { notifications: notificationRepository(...transaction), repoAccess, directory },
    actor,
    input,
    now,
  )
}
