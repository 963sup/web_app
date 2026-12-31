import {
  executeManual,
  workflows,
} from '../../modules/automation/application/automation-workflow.services'
import type {
  ManualExecution,
  WorkflowPhase,
} from '../../modules/automation/application/automation-workflow.services'
import { milestoneTracking } from '../../modules/issues/application/issues-milestone-tracking.services'
import { actionsStore, enqueueClosure } from './actions.server'
import { enqueueCommittedActivity } from './activity.server'
import { drainOutboxAfterCommit } from './notifications.server'
import { achievementStore } from '../../modules/achievements/adapters/achievements-grant.outbound'
import { handleAchievementsWorkspace } from '../../modules/achievements/adapters/achievements-workspace.inbound'
import { handleCollaborationWorkspace } from '../../modules/collaboration/adapters/collaboration-workspace.inbound'
import {
  accessibleRepositories,
  anyRepositoryAccess,
  homeRepositories,
  internalRepositories,
  ownerRepositories,
  repositoryAssigneeEligibility,
  repositoryDiscovery,
  workflowApproval,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { handleDiscussionsWorkspace } from '../../modules/discussions/adapters/discussions-workspace.inbound'
import { discussionWorkQuery } from '../../modules/discussions/application/discussions-discussion-access.queries'
import type { DiscussionActivityEvent } from '../../modules/discussions/domain/discussions-discussion-activity.events'
import { handleEnterpriseWorkspace } from '../../modules/enterprise/adapters/enterprise-workspace.inbound'
import { enterprise } from '../../modules/enterprise/application/enterprise-enterprise.commands'
import {
  affiliatedTeams,
  canManageEnterprise,
  scopeQuery,
} from '../../modules/enterprise/application/enterprise-scope.queries'
import {
  accountPins,
  isEligibleAccount,
  loadCurrentAccountView,
  updatePublicProfile,
} from '../../modules/identity/application/identity-account.services'
import {
  claimUserHandle,
  createUserDirectory,
} from '../../modules/identity/application/identity-directory.services'
import { accountId } from '../../modules/identity/domain/identity-account-id.value-objects'
import { handleIssuesWorkspace } from '../../modules/issues/adapters/issues-workspace.inbound'
import {
  issueLookup,
  issueWorkQuery,
  openIssueCount,
} from '../../modules/issues/application/issues-issue-access.queries'
import type { IssueActivityEvent } from '../../modules/issues/domain/issues-issue-activity.events'
import { handleMyWorkWorkspace } from '../../modules/my-work/adapters/my-work-workspace.inbound'
import { handleNotificationsWorkspace } from '../../modules/notifications/adapters/notifications-workspace.inbound'
import {
  notification,
  repositorySubscriptions,
} from '../../modules/notifications/application/notifications-notification.commands'
import type { NotificationPreferencePatch } from '../../modules/notifications/domain/notifications-notification-preference.aggregates'
import { handleOrganizationTeamWorkspace } from '../../modules/organization/adapters/organization-workspace.inbound'
import {
  accessQuery,
  canManageOrganization,
  grantCandidates,
  memberCount,
  memberships,
  organizationAuthority,
  searchDirectory,
  teamNames,
} from '../../modules/organization/application/organization-access.queries'
import { govern } from '../../modules/organization/application/organization-govern.commands'
import { login } from '../../modules/organization/domain/organization-login.value-objects'
import { handleProjectWorkspace } from '../../modules/project/adapters/project-workspace.inbound'
import { project } from '../../modules/project/application/project-project.commands'
import { socialStore } from '../../modules/social/adapters/social-follow.outbound'
import { handleSocialWorkspace } from '../../modules/social/adapters/social-workspace.inbound'
import { digest } from '../../platform/session/session.server'
import { authorizeRequest } from '../../platform/authorization/gate.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { notificationStore as notificationRepository } from '../../modules/notifications/adapters/notifications-notification.outbound'
import { projectStore } from '../../modules/project/adapters/project-project.outbound'
import { discussionStore } from '../../modules/discussions/adapters/discussions-discussion.outbound'
import { issueStore } from '../../modules/issues/adapters/issues-issue.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { auditReader } from '../../infrastructure/firebase/audit.server'
import { outboxWriter } from '../../infrastructure/firebase/outbox.server'
import { sequences as sequenceStore } from '../../infrastructure/firebase/sequence.server'
import { sessions as sessionStore } from '../../infrastructure/firebase/session.server'

async function withWorkspaceStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    store: ReturnType<typeof sessionStore>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    issues: ReturnType<typeof issueStore>,
    projects: ReturnType<typeof projectStore>,
    sequence: ReturnType<typeof sequenceStore>,
    discussions: ReturnType<typeof discussionStore>,
    notifications: ReturnType<typeof notificationRepository>,
    social: ReturnType<typeof socialStore>,
    achievements: ReturnType<typeof achievementStore>,
    outbox: ReturnType<typeof outboxWriter>,
    audit: ReturnType<typeof auditReader>,
    actions: ReturnType<typeof actionsStore>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      accountStore(db, tx),
      sessionStore(db, tx),
      registry(db, tx),
      catalog(db, tx),
      groups(db, tx),
      issueStore(db, tx),
      projectStore(db, tx),
      sequenceStore(db, tx),
      discussionStore(db, tx),
      notificationRepository(db, tx),
      socialStore(db, tx),
      achievementStore(db, tx),
      outboxWriter(db, tx),
      auditReader(db, tx),
      actionsStore(db, tx),
    ),
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function narrowProjects(raw: unknown) {
  if (!isRecord(raw) || typeof raw.canCreate !== 'boolean' || !Array.isArray(raw.projects))
    throw Error('Invalid project projection')
  const projects = raw.projects.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.number !== 'number' ||
      typeof item.title !== 'string' ||
      typeof item.closed !== 'boolean'
    ) {
      throw Error('Invalid project projection')
    }
    return {
      number: item.number,
      title: item.title,
      description: typeof item.description === 'string' ? item.description : '',
      closed: item.closed,
    }
  })
  return { projects, canCreate: raw.canCreate }
}

function narrowStringList(raw: unknown): Array<string> {
  if (!Array.isArray(raw) || !raw.every((item) => typeof item === 'string')) {
    throw Error('Invalid list projection')
  }
  return raw
}

function narrowUnreadCount(raw: unknown): number {
  if (!isRecord(raw) || typeof raw.unreadCount !== 'number') {
    throw Error('Invalid notification projection')
  }
  return raw.unreadCount
}

function narrowTeams(
  raw: unknown,
): Array<{ team: string; parent: string; role: string | null; owner: boolean }> {
  if (!Array.isArray(raw)) throw Error('Invalid team projection')
  return raw.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.team !== 'string' ||
      typeof item.parent !== 'string' ||
      (item.role !== null && typeof item.role !== 'string') ||
      typeof item.owner !== 'boolean'
    ) {
      throw Error('Invalid team projection')
    }
    return { team: item.team, parent: item.parent, role: item.role, owner: item.owner }
  })
}

type WorkspaceInput = {
  requestId?: string
  revision?: number
  preview?: boolean
  generation?: number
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
  reaction?: string
  active?: boolean
  reason?: string
  number?: number | string
  adjacent?: string
  target?: string
  level?: string
  parent?: string
  itemId?: string
  status?: string
  expectedEvent?: string
  id?: string
  issueOwner?: string
  issueRepo?: string
  issueNumber?: number | string
  category?: string
  locked?: boolean
  commentId?: string | null
  assignee?: string
  closed?: boolean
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
  profile?: unknown
  expectedUser?: string
  ids?: Array<string>
  view?: string
  term?: string
  includeDone?: boolean
  limit?: number
  preferences?: NotificationPreferencePatch
  threadKind?: string
  threadNumber?: number | string
  scopeKind?: unknown
  scopeId?: unknown
  kind?: unknown
  repository?: unknown
  search?: unknown
  sort?: unknown
  cursor?: unknown
  scope?: unknown
  label?: unknown
  author?: unknown
  answered?: unknown
}

export async function workspace(token: string, payload: unknown) {
  if (!isRecord(payload)) throw Error('Invalid operation')
  const input: WorkspaceInput = payload
  if (typeof input.op !== 'string') throw Error('Invalid operation')
  const key = await digest(token)
  if (input.op !== 'actions' || input.action !== 'run')
    return executeWorkspace(key, input, 'accept', {})
  return executeManual(
    input,
    (phase, context) => executeWorkspace(key, input, phase, context),
    (apply) => firebaseTransaction((db, tx) => apply(actionsStore(db, tx))),
  )
}

async function executeWorkspace(
  key: string,
  input: WorkspaceInput,
  phase: WorkflowPhase,
  context: ManualExecution,
) {
  const now = Date.now()
  let enqueuedCount = 0

  const result = await withWorkspaceStores(
    async (
      accounts,
      store,
      organizations,
      repositories,
      enterprises,
      issues,
      projects,
      sequence,
      discussions,
      notifications,
      social,
      achievements,
      outbox,
      audit,
      actions,
    ) => {
      // Firestore may retry the callback; only the committed attempt may emit events.
      const pendingIssueEvents: Array<IssueActivityEvent> = []
      const pendingDiscussionEvents: Array<DiscussionActivityEvent> = []
      enqueuedCount = 0
      const snapshot = await store.read(key)
      const eligible = (id: string) => isEligibleAccount(accounts, id)
      const request = await authorizeRequest(
        crypto.randomUUID(),
        resolvePrincipal(snapshot, now),
        (p) => eligible(p.userId),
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
      const ownerHandle = async (id: string) => (await accounts.load(accountId(id)))?.handle ?? id
      const emitIssue = (event: IssueActivityEvent) => {
        pendingIssueEvents.push(event)
      }
      const emitDiscussion = (event: DiscussionActivityEvent) => {
        pendingDiscussionEvents.push(event)
      }

      const approvalCheck = (
        owner: { kind: 'personal' | 'organization'; targetId: string },
        repoKey: string,
      ) => {
        const resolve = workflowApproval(repositories, access, enterpriseScope, eligible, {
          kind: owner.kind,
          ownerId: owner.targetId,
          name: input.repo ?? '',
          repository: repoKey,
        })
        return async (by: string, scope: string) => !!(await resolve(by, scope))
      }
      const op = input.op

      if (op === 'actions') {
        context.step = 'inspect'
        const owner = await directory.resolveOwner(input.owner)
        const target = {
          kind: owner.kind,
          ownerId: owner.targetId,
          ownerHandle: owner.slug,
          name: input.repo ?? '',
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
        enqueuedCount += enqueueCommittedActivity(
          outbox,
          pendingIssueEvents,
          pendingDiscussionEvents,
          now,
        )
        return answer
      }
      if (op === 'updatePublicProfile') return updatePublicProfile(accounts, actor, input.profile)
      if (op === 'pins') {
        if (input.expectedUser !== actor) throw Error('Denied')
        return accountPins(accounts, actor, input.action, input.target, input.adjacent)
      }
      if (op === 'claimHandle') {
        return claimUserHandle(accounts, lookupOrg, actor, input.handle)
      }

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
          { ...input, op },
        )
      }

      if (op === 'directorySearch')
        return searchDirectory(
          organizations,
          actor,
          input.search,
          async (id) => (await loadCurrentAccountView(accounts, id))?.handle,
        )
      if (op === 'home') {
        const account = await accounts.load(accountId(actor))
        const [orgs, homeRepos] = await Promise.all([
          memberships(organizations, actor),
          homeRepositories(
            repositories,
            access,
            actor,
            enterpriseScope,
            account?.handle ?? actor,
            ownerHandle,
          ),
        ])
        const personalProjects = narrowProjects(
          await project(
            projects,
            sequence,
            access,
            lookupIssue,
            actor,
            { action: 'list', ownerKind: 'personal', ownerId: actor },
            now,
          ),
        ).projects.map(({ number, title, closed }) => ({ number, title, closed }))
        const enterpriseList = narrowStringList(
          await enterprise(enterprises, access, actor, { action: 'mine' }, eligible),
        )
        const unreadCount = narrowUnreadCount(
          await notification(notifications, repoAccess, actor, { action: 'unreadCount' }, now),
        )
        const target = process.env.WEB_APP_FEEDBACK_REPOSITORY?.trim().split('/')
        let feedback: { owner: string; repo: string } | undefined
        if (target?.length === 2 && target[0] && target[1]) {
          try {
            const owner = await directory.resolveOwner(target[0])
            const repo = await repoAccess(owner.kind, owner.targetId, target[1])
            if (!repo.archived) feedback = { owner: owner.slug, repo: repo.name }
          } catch {
            // An unavailable optional destination must not expose its name or block Home.
          }
        }
        return {
          ...(feedback && { feedback }),
          userId: actor,
          profile: account?.profile,
          handle: account?.handle ?? null,
          unreadNotifications: unreadCount,
          organizations: orgs,
          ...homeRepos,
          personalProjects,
          enterprises: enterpriseList,
        }
      }

      if (op === 'owner') {
        const resolved = await directory.resolveOwner(input.owner)
        if (resolved.kind === 'personal') {
          const isSelf = resolved.targetId === actor
          const repos = await ownerRepositories(
            repositories,
            access,
            actor,
            enterpriseScope,
            resolved.kind,
            resolved.targetId,
          )
          const proj = isSelf
            ? narrowProjects(
                await project(
                  projects,
                  sequence,
                  access,
                  lookupIssue,
                  actor,
                  { action: 'list', ownerKind: 'personal', ownerId: resolved.targetId },
                  now,
                ),
              )
            : { canCreate: false, projects: [] }
          return {
            kind: 'user' as const,
            profile: (await accounts.load(accountId(resolved.targetId)))?.profile,
            handle: resolved.slug,
            isSelf,
            canCreateRepository: isSelf,
            canCreateProject: proj.canCreate,
            repos: repos.map((r) => ({ name: r.name, permission: r.permission })),
            projects: proj.projects,
          }
        }
        const orgRecord = await organizations.load(login(resolved.targetId))
        const { role, canAdmin } = await organizationAuthority(access, resolved.targetId, actor)
        if (!orgRecord || !role) throw Error('Denied')
        const repos = await ownerRepositories(
          repositories,
          access,
          actor,
          enterpriseScope,
          resolved.kind,
          resolved.targetId,
        )
        const teams = narrowTeams(
          await govern(
            organizations,
            actor,
            { op: 'team', org: resolved.targetId, action: 'list' },
            eligible,
          ),
        )
        const proj = narrowProjects(
          await project(
            projects,
            sequence,
            access,
            lookupIssue,
            actor,
            { action: 'list', ownerKind: 'organization', ownerId: resolved.targetId },
            now,
          ),
        )
        const source = orgRecord.discussionRepositoryId
          ? await repositories.sourceName(orgRecord.org, orgRecord.discussionRepositoryId)
          : undefined
        return {
          ...(source && repos.some((r) => r.name === source) ? { discussionSource: source } : {}),
          kind: 'organization' as const,
          org: orgRecord.org,
          name: orgRecord.name,
          role,
          following: await social.followsOrg(actor, orgRecord.org),
          canAdmin,
          canCreateRepository: canAdmin,
          canCreateProject: proj.canCreate,
          basePermission: orgRecord.basePermission ?? 'none',
          memberCount: await memberCount(organizations, resolved.targetId),
          repos: repos.map((r) => ({ name: r.name, permission: r.permission })),
          teams,
          projects: proj.projects,
        }
      }

      if (op === 'star') {
        if (typeof input.active !== 'boolean' || !input.repo) throw Error('Invalid star')
        const owner = await directory.resolveOwner(input.owner)
        const { repositoryId } = await repoAccess(owner.kind, owner.targetId, input.repo)
        await repositories.setStar(actor, repositoryId, input.active, now)
        return { starred: input.active }
      }
      if (op === 'weeklyTrending' || op === 'recommendedRepos' || op === 'stars')
        return repositoryDiscovery(
          repositories,
          access,
          actor,
          enterpriseScope,
          op,
          now,
          ownerHandle,
        )
      if (op === 'followOrganization') {
        if (typeof input.active !== 'boolean' || typeof input.org !== 'string')
          throw Error('Invalid follow')
        const org = login(input.org)
        if (
          input.active &&
          (!(await organizationAuthority(access, org, actor)).canRead ||
            !(await organizations.load(org)))
        )
          throw Error('Denied')
        await social.setOrgFollow(actor, org, input.active, now)
        return { following: input.active }
      }
      if (op === 'activityFeed') {
        const [follows, orgs] = await Promise.all([
          social.listFollowing(actor),
          social.followedOrgs(actor),
        ])
        if (!follows.length && !orgs.length) return { items: [] }
        const visible = await accessibleRepositories(repositories, access, actor, enterpriseScope)()
        if (!visible.length) return { items: [] }
        const byId = new Map(visible.map((repo) => [String(repo.repositoryId), repo]))
        const activities = await Promise.all(
          follows.map(async ({ followeeId }) => {
            const user = await accounts.load(accountId(followeeId))
            if (user?.status !== 'active') return []
            const rows = []
            for (const [id, starredAt] of await repositories.starsBy(followeeId)) {
              const repo = byId.get(id)
              if (repo && starredAt) rows.push({ user: user.handle ?? followeeId, repo, starredAt })
            }
            return rows
          }),
        )
        const sources = new Map<string, { owner: string; name: string; since: number }>()
        await Promise.all(
          orgs.map(async ({ org, since }) => {
            if (!(await organizationAuthority(access, org, actor)).canRead) return
            const id = (await organizations.load(login(org)))?.discussionRepositoryId
            const repo = id && byId.get(id)
            if (repo && repo.ownerKind === 'organization' && repo.ownerId === org)
              sources.set(repo.repositoryId, { owner: org, name: repo.name, since })
          }),
        )
        const threads = sources.size
          ? await discussions.listByRepositories([...sources.keys()])
          : []
        const posts = threads.flatMap((thread) => {
          const source = sources.get(thread.repositoryId)
          if (!source || thread.createdAt < source.since || thread.createdAt > now) return []
          return [
            {
              kind: 'discussion' as const,
              owner: source.owner,
              name: source.name,
              number: thread.number,
              title: thread.title,
              createdAt: thread.createdAt,
            },
          ]
        })
        const recent = activities
          .flat()
          .sort((a, b) => b.starredAt - a.starredAt)
          .slice(0, 20)
        const items = await Promise.all(
          recent.map(async ({ user, repo, starredAt }) => ({
            kind: 'star' as const,
            user,
            createdAt: starredAt,
            name: repo.name,
            owner: repo.ownerKind === 'personal' ? await ownerHandle(repo.ownerId) : repo.ownerId,
          })),
        )
        return {
          items: [...items, ...posts].sort((a, b) => b.createdAt - a.createdAt).slice(0, 20),
        }
      }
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
          { ...input, op },
        )
      }

      let response: unknown
      if (op === 'issue' || op === 'milestone' || op === 'issueRelation') {
        response = await handleIssuesWorkspace(
          {
            issues,
            sequence,
            repoAccess,
            directory,
            assigneeEligible,
            onClose: async (repoKey, milestone, transition) => {
              const owner = await directory.resolveOwner(input.owner)
              enqueuedCount += await enqueueClosure(
                actions,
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
                  name: input.repo ?? '',
                },
                approvalCheck(owner, repoKey),
              )
            },
            emitActivity: emitIssue,
          },
          actor,
          { ...input, op },
          now,
        )
      } else if (op === 'discussion') {
        response = await handleDiscussionsWorkspace(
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
      } else {
        response = null
      }

      if (op === 'issue' || op === 'milestone' || op === 'issueRelation' || op === 'discussion') {
        enqueuedCount += enqueueCommittedActivity(
          outbox,
          pendingIssueEvents,
          pendingDiscussionEvents,
          now,
        )
        return response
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

      if (op === 'social') {
        return handleSocialWorkspace({ social, directory }, actor, { ...input, op }, now)
      }

      if (op === 'achievements') {
        return handleAchievementsWorkspace({ achievements, directory }, { ...input, op })
      }

      if (op === 'audit') {
        const scopeKind = input.scopeKind
        if (
          (scopeKind !== 'enterprise' && scopeKind !== 'organization') ||
          typeof input.scopeId !== 'string'
        ) {
          throw Error('Invalid audit scope')
        }
        const scopeId = input.scopeId.trim().toLowerCase()
        if (!scopeId) throw Error('Invalid audit scope')
        if (scopeKind === 'enterprise') {
          if (!(await canManageEnterprise(enterprises, actor, scopeId))) {
            throw Error('Denied')
          }
        } else {
          if (!(await canManageOrganization(access, scopeId, actor))) {
            throw Error('Denied')
          }
        }
        const entries = await audit.list({
          scopeKind,
          scopeId,
          limit: input.limit,
        })
        return Promise.all(
          entries.map(async (entry) => ({
            id: entry.id,
            actorLabel: entry.actorId ? await directory.displayUser(entry.actorId) : 'system',
            action: entry.action,
            outcome: entry.outcome,
            targetKind: entry.target.kind,
            targetId: entry.target.id,
            occurredAtMs: entry.occurredAtMs,
            summary: entry.summary,
          })),
        )
      }

      if (op === 'enterprise')
        return handleEnterpriseWorkspace(
          {
            enterprises,
            access,
            eligible,
            directory,
            internalRepositories: (org, id) => internalRepositories(repositories, org, id),
          },
          actor,
          input,
        )

      throw Error('Unknown workspace operation')
    },
  )

  if (enqueuedCount > 0)
    await drainOutboxAfterCommit(now, 25, input.op === 'milestone' && input.state === 'closed')

  return result
}
