import { handleCollaborationWorkspace } from '../../modules/collaboration/adapters/collaboration-workspace.inbound'
import {
  accessibleRepositories,
  repositoryDiscovery,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { discussionWorkQuery } from '../../modules/discussions/application/discussions-discussion-access.queries'
import { affiliatedTeams } from '../../modules/enterprise/application/enterprise-scope.queries'
import {
  issueWorkQuery,
  openIssueCount,
} from '../../modules/issues/application/issues-issue-access.queries'
import { handleMyWorkWorkspace } from '../../modules/my-work/adapters/my-work-workspace.inbound'
import { handleNotificationsWorkspace } from '../../modules/notifications/adapters/notifications-workspace.inbound'
import { repositorySubscriptions } from '../../modules/notifications/application/notifications-notification.commands'
import type { WorkspaceRequest } from './workspace-contract'
import {
  grantCandidates,
  teamNames,
} from '../../modules/organization/application/organization-access.queries'
import { handleProjectWorkspace } from '../../modules/project/adapters/project-workspace.inbound'
import type { WorkspaceContext } from './workspace-context.server'

export async function dispatchResources(
  {
    organizations,
    repositories,
    enterprises,
    issues,
    projects,
    sequence,
    discussions,
    notifications,
    now,
    eligible,
    actor,
    access,
    enterpriseScope,
    repoAccess,
    lookupIssue,
    directory,
    ownerHandle,
  }: Pick<
    WorkspaceContext,
    | 'organizations'
    | 'repositories'
    | 'enterprises'
    | 'issues'
    | 'projects'
    | 'sequence'
    | 'discussions'
    | 'notifications'
    | 'now'
    | 'eligible'
    | 'actor'
    | 'access'
    | 'enterpriseScope'
    | 'repoAccess'
    | 'lookupIssue'
    | 'directory'
    | 'ownerHandle'
  >,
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
        | 'notification'
        | 'subscription'
    }
  >,
) {
  const { op } = input
  if (op === 'myWork') {
    return handleMyWorkWorkspace(
      {
        accessibleRepositories: accessibleRepositories(
          repositories,
          access,
          actor,
          enterpriseScope,
        ),
        queryIssues: issueWorkQuery(issues),
        queryDiscussions: discussionWorkQuery(discussions),
        directory,
      },
      actor,
      input,
    )
  }

  if (op === 'star') {
    if (!input.repo) throw Error('Invalid star')
    const owner = await directory.resolveOwner(input.owner)
    const { repositoryId } = await repoAccess(owner.kind, owner.targetId, input.repo)
    await repositories.setStar(actor, repositoryId, input.active, now)
    return { starred: input.active }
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
        subscriptions: (id) => repositorySubscriptions(notifications, id, actor),
        openIssues: (id) => openIssueCount(issues, id),
        discussionCount: async (id) => (await discussions.list(id)).length,
        projectCount: async (kind, owner) => (await projects.list(kind, owner)).length,
        organizationTeams: (org) => teamNames(organizations, org),
        enterpriseTeams: (org) => affiliatedTeams(enterprises, org),
      },
      actor,
      input,
    )
  }

  if (op === 'repoProjects' || op === 'project' || op === 'projectField') {
    return handleProjectWorkspace(
      { projects, sequence, access, repoAccess, lookupIssue, directory },
      actor,
      input,
      now,
    )
  }

  return handleNotificationsWorkspace({ notifications, repoAccess, directory }, actor, input, now)
}
