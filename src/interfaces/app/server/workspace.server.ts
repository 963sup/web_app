import { handleCollaborationWorkspace } from '../../../modules/collaboration/adapters/collaboration-workspace.inbound'
import { repository } from '../../../modules/collaboration/application/collaboration-repository.commands'
import {
  anyRepositoryAccess,
  repositoryAssigneeEligibility,
} from '../../../modules/collaboration/application/collaboration-repository.queries'
import { handleDiscussionsWorkspace } from '../../../modules/discussions/adapters/discussions-workspace.inbound'
import type { DiscussionActivityEvent } from '../../../modules/discussions/domain/discussions-discussion-activity.events'
import { handleEnterpriseWorkspace } from '../../../modules/enterprise/adapters/enterprise-workspace.inbound'
import { enterprise } from '../../../modules/enterprise/application/enterprise-enterprise.commands'
import { scopeQuery } from '../../../modules/enterprise/application/enterprise-scope.queries'
import { channelBindingQuery } from '../../../modules/identity/application/identity-channel-binding.queries'
import { currentAccount } from '../../../modules/identity/application/identity-current-account.queries'
import {
  claimUserHandle,
  createUserDirectory,
} from '../../../modules/identity/application/identity-directory.services'
import { accountId } from '../../../modules/identity/domain/identity-account-id.value-objects'
import { handleIssuesWorkspace } from '../../../modules/issues/adapters/issues-workspace.inbound'
import { issueLookup } from '../../../modules/issues/application/issues-issue-access.queries'
import type { IssueActivityEvent } from '../../../modules/issues/domain/issues-issue-activity.events'
import { handleNotificationsWorkspace } from '../../../modules/notifications/adapters/notifications-workspace.inbound'
import {
  handleDiscussionActivity,
  handleIssueActivity,
} from '../../../modules/notifications/application/notifications-activity.event-handlers'
import { notification } from '../../../modules/notifications/application/notifications-notification.commands'
import type { NotificationPreferencePatch } from '../../../modules/notifications/domain/notifications-notification-preference.aggregates'
import { handleOrganizationTeamWorkspace } from '../../../modules/organization/adapters/organization-workspace.inbound'
import { accessQuery } from '../../../modules/organization/application/organization-access.queries'
import { govern } from '../../../modules/organization/application/organization-govern.commands'
import { login } from '../../../modules/organization/domain/organization-login.value-objects'
import { handleProjectWorkspace } from '../../../modules/project/adapters/project-workspace.inbound'
import { project } from '../../../modules/project/application/project-project.commands'
import { digest } from '../../../platform/session/session.server'
import { authorizeRequest } from './request.server'
import { withIdentity } from './root.server'

type WorkspaceInput = {
  op?: unknown
  owner?: string
  repo?: string
  org?: string
  team?: string
  enterprise?: string
  action?: string
  handle?: string
  name?: string
  title?: string
  body?: string
  description?: string
  labels?: string
  state?: string
  reason?: string
  number?: number | string
  target?: string
  level?: string
  parent?: string
  itemId?: string
  status?: string
  id?: string
  issueOwner?: string
  issueRepo?: string
  issueNumber?: number | string
  category?: string
  locked?: boolean
  commentId?: string | null
  assignee?: string
  assignees?: ReadonlyArray<string>
  milestoneNumber?: number | string | null
  dueOn?: number | string | null
  targetOwner?: string
  targetRepo?: string
  targetNumber?: number | string
  fieldId?: string
  fieldKind?: string
  value?: string | number | null
  options?: ReadonlyArray<string>
  optionName?: string
  iterationTitle?: string
  startDate?: number | string
  durationDays?: number | string
  repositoryId?: string
  unreadOnly?: boolean
  includeDone?: boolean
  limit?: number
  preferences?: NotificationPreferencePatch
  threadKind?: string
  threadNumber?: number | string
}

export async function workspace(token: string, payload: unknown) {
  if (!payload || typeof payload !== 'object') throw Error('Invalid operation')
  const input = payload as WorkspaceInput
  if (typeof input.op !== 'string') throw Error('Invalid operation')
  const key = await digest(token)
  const now = Date.now()
  const pendingIssueEvents: Array<IssueActivityEvent> = []
  const pendingDiscussionEvents: Array<DiscussionActivityEvent> = []

  const result = await withIdentity(
    async (
      accounts,
      store,
      organizations,
      repositories,
      enterprises,
      _schedules,
      issues,
      projects,
      sequence,
      _bots,
      discussions,
      notifications,
    ) => {
      const snapshot = await store.read(key)
      const eligible = async (id: string) =>
        Boolean(currentAccount(await accounts.load(accountId(id)), id))
      const request = await authorizeRequest(crypto.randomUUID(), snapshot, now, (p) =>
        eligible(p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const access = accessQuery(organizations)
      const enterpriseScope = scopeQuery(enterprises, access)
      const repoAccess = anyRepositoryAccess(repositories, access, actor, enterpriseScope)
      const assigneeEligible = repositoryAssigneeEligibility(
        repositories,
        access,
        enterpriseScope,
        eligible,
      )
      const lookupIssue = issueLookup(issues, repoAccess)
      const lookupOrg = async (slug: string) => (await organizations.load(login(slug))) ?? null
      const directory = createUserDirectory(accounts, lookupOrg)
      const emitIssue = (event: IssueActivityEvent) => {
        pendingIssueEvents.push(event)
      }
      const emitDiscussion = (event: DiscussionActivityEvent) => {
        pendingDiscussionEvents.push(event)
      }

      const op = input.op

      if (op === 'claimHandle') {
        return claimUserHandle(accounts, lookupOrg, actor, input.handle)
      }

      if (op === 'home') {
        const account = await accounts.load(accountId(actor))
        const orgs = (await govern(organizations, actor, { op: 'mine' }, eligible)) as Array<{
          org: string
          role: string
        }>
        const personalRepos = (await repository(
          repositories,
          access,
          actor,
          { action: 'list', kind: 'personal', ownerId: actor },
          eligible,
          enterpriseScope,
        )) as Array<{ owner: string; name: string; permission: string }>
        const sharedRepos = (await repository(
          repositories,
          access,
          actor,
          { action: 'shared' },
          eligible,
          enterpriseScope,
        )) as Array<{ owner: string; name: string; permission: string }>
        const personalProjects = (await project(
          projects,
          sequence,
          access,
          lookupIssue,
          actor,
          { action: 'list', ownerKind: 'personal', ownerId: actor },
          now,
        )) as { projects: Array<{ number: number; title: string; closed: boolean }> }
        const enterpriseList = (await enterprise(
          enterprises,
          access,
          actor,
          { action: 'mine' },
          eligible,
        )) as Array<string>
        const unread = (await notification(
          notifications,
          repoAccess,
          actor,
          { action: 'unreadCount' },
          now,
        )) as { unreadCount: number }
        return {
          userId: actor,
          handle: account?.handle ?? null,
          unreadNotifications: unread.unreadCount,
          organizations: orgs,
          personalRepos: personalRepos.map((r) => ({
            owner: account?.handle ?? actor,
            name: r.name,
            permission: r.permission,
          })),
          sharedRepos: await Promise.all(
            sharedRepos.map(async (r) => {
              const [k, id] = r.owner.split(':')
              if (k === 'personal') {
                const ownerAcc = await accounts.load(accountId(id))
                return { owner: ownerAcc?.handle ?? id, name: r.name, permission: r.permission }
              }
              return { owner: id, name: r.name, permission: r.permission }
            }),
          ),
          personalProjects: personalProjects.projects,
          enterprises: enterpriseList,
        }
      }

      if (op === 'owner') {
        const resolved = await directory.resolveOwner(input.owner)
        if (resolved.kind === 'personal') {
          const isSelf = resolved.targetId === actor
          const repos = (await repository(
            repositories,
            access,
            actor,
            { action: 'list', kind: 'personal', ownerId: resolved.targetId },
            eligible,
            enterpriseScope,
          )) as Array<{ owner: string; name: string; permission: string }>
          const proj = isSelf
            ? ((await project(
                projects,
                sequence,
                access,
                lookupIssue,
                actor,
                { action: 'list', ownerKind: 'personal', ownerId: resolved.targetId },
                now,
              )) as {
                projects: Array<{
                  number: number
                  title: string
                  description: string
                  closed: boolean
                }>
              })
            : { projects: [] }
          return {
            kind: 'user' as const,
            handle: resolved.slug,
            isSelf,
            repos: repos.map((r) => ({ name: r.name, permission: r.permission })),
            projects: proj.projects,
          }
        }
        const orgRecord = await organizations.load(login(resolved.targetId))
        const role = await access.role(resolved.targetId, actor)
        if (!orgRecord || !role) throw Error('Denied')
        const repos = (await repository(
          repositories,
          access,
          actor,
          { action: 'list', kind: 'organization', ownerId: resolved.targetId },
          eligible,
          enterpriseScope,
        )) as Array<{ owner: string; name: string; permission: string }>
        const teams = (await govern(
          organizations,
          actor,
          { op: 'team', org: resolved.targetId, action: 'list' },
          eligible,
        )) as Array<{ team: string; parent: string; role: string | null; owner: boolean }>
        const proj = (await project(
          projects,
          sequence,
          access,
          lookupIssue,
          actor,
          { action: 'list', ownerKind: 'organization', ownerId: resolved.targetId },
          now,
        )) as {
          projects: Array<{ number: number; title: string; description: string; closed: boolean }>
        }
        return {
          kind: 'organization' as const,
          org: orgRecord.org,
          name: orgRecord.name,
          role,
          canAdmin: role === 'owner',
          repos: repos.map((r) => ({ name: r.name, permission: r.permission })),
          teams,
          projects: proj.projects,
        }
      }

      if (op === 'repo' || op === 'repoAction') {
        return handleCollaborationWorkspace(
          { repositories, access, enterpriseScope, eligible, directory },
          actor,
          { ...input, op },
        )
      }

      if (op === 'issue' || op === 'milestone' || op === 'issueRelation') {
        return handleIssuesWorkspace(
          {
            issues,
            sequence,
            repoAccess,
            directory,
            assigneeEligible,
            emitActivity: emitIssue,
          },
          actor,
          { ...input, op },
          now,
        )
      }

      if (op === 'discussion') {
        return handleDiscussionsWorkspace(
          {
            discussions,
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

      if (op === 'repoProjects' || op === 'project' || op === 'projectField') {
        return handleProjectWorkspace(
          { projects, sequence, access, repoAccess, lookupIssue, directory },
          actor,
          { ...input, op },
          now,
        )
      }

      if (op === 'notification' || op === 'subscription') {
        return handleNotificationsWorkspace(
          { notifications, repoAccess, directory },
          actor,
          { ...input, op },
          now,
        )
      }

      if (op === 'team') {
        return handleOrganizationTeamWorkspace(
          { organizations, access, eligible, directory },
          actor,
          input,
        )
      }

      if (op === 'enterprise') {
        return handleEnterpriseWorkspace({ enterprises, access, eligible, directory }, actor, input)
      }

      throw Error('Unknown workspace operation')
    },
  )

  // Post-commit transactional fan-out: reads subscriptions/preferences/access before writing
  // notifications + outboxEvents atomically (zero Firestore read-after-write violation).
  if (pendingIssueEvents.length || pendingDiscussionEvents.length) {
    try {
      await withIdentity(
        async (
          accounts,
          _store,
          organizations,
          repositories,
          enterprises,
          _schedules,
          _issues,
          _projects,
          _sequence,
          _bots,
          _discussions,
          notifications,
          outbox,
        ) => {
          const eligible = async (id: string) =>
            Boolean(currentAccount(await accounts.load(accountId(id)), id))
          const access = accessQuery(organizations)
          const enterpriseScope = scopeQuery(enterprises, access)
          const canReadRepository = repositoryAssigneeEligibility(
            repositories,
            access,
            enterpriseScope,
            eligible,
          )
          const lookupChannel = channelBindingQuery(accounts)
          const deps = { canReadRepository, lookupChannel, outbox }
          for (const ev of pendingIssueEvents) {
            await handleIssueActivity(notifications, deps, ev, now)
          }
          for (const ev of pendingDiscussionEvents) {
            await handleDiscussionActivity(notifications, deps, ev, now)
          }
        },
      )
    } catch {
      // Primary governance transaction already committed; notification fan-out failure never rolls it back.
    }
  }

  return result
}
