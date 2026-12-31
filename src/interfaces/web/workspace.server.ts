import { workflows } from '../../modules/automation/application/automation-workflow.services'
import { milestoneTracking } from '../../modules/issues/application/issues-milestone-tracking.services'
import { actionsStore, enqueueClosure } from './actions.server'
import { enqueueCommittedActivity } from './activity.server'
import { drainOutboxAfterCommit } from './notifications.server'
import { achievementStore } from '../../modules/achievements/adapters/achievements-grant.outbound'
import { handleAchievementsWorkspace } from '../../modules/achievements/adapters/achievements-workspace.inbound'
import { handleCollaborationWorkspace } from '../../modules/collaboration/adapters/collaboration-workspace.inbound'
import { repository } from '../../modules/collaboration/application/collaboration-repository.commands'
import {
  accessibleRepositories,
  anyRepositoryAccess,
  repositoryAssigneeEligibility,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { handleDiscussionsWorkspace } from '../../modules/discussions/adapters/discussions-workspace.inbound'
import { discussionWorkQuery } from '../../modules/discussions/application/discussions-discussion-access.queries'
import type { DiscussionActivityEvent } from '../../modules/discussions/domain/discussions-discussion-activity.events'
import { handleEnterpriseWorkspace } from '../../modules/enterprise/adapters/enterprise-workspace.inbound'
import { enterprise } from '../../modules/enterprise/application/enterprise-enterprise.commands'
import {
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
} from '../../modules/issues/application/issues-issue-access.queries'
import type { IssueActivityEvent } from '../../modules/issues/domain/issues-issue-activity.events'
import { handleMyWorkWorkspace } from '../../modules/my-work/adapters/my-work-workspace.inbound'
import { handleNotificationsWorkspace } from '../../modules/notifications/adapters/notifications-workspace.inbound'
import { notification } from '../../modules/notifications/application/notifications-notification.commands'
import type { NotificationPreferencePatch } from '../../modules/notifications/domain/notifications-notification-preference.aggregates'
import { handleOrganizationTeamWorkspace } from '../../modules/organization/adapters/organization-workspace.inbound'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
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

function narrowRepos(raw: unknown): Array<{ owner: string; name: string; permission: string }> {
  if (!Array.isArray(raw)) throw Error('Invalid repository projection')
  return raw.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.owner !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.permission !== 'string'
    ) {
      throw Error('Invalid repository projection')
    }
    return { owner: item.owner, name: item.name, permission: item.permission }
  })
}

function narrowProjects(
  raw: unknown,
): Array<{ number: number; title: string; description: string; closed: boolean }> {
  if (!isRecord(raw) || !Array.isArray(raw.projects)) throw Error('Invalid project projection')
  return raw.projects.map((item) => {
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

function narrowOrgMemberships(raw: unknown): Array<{ org: string; role: string }> {
  if (!Array.isArray(raw)) throw Error('Invalid organization projection')
  return raw.map((item) => {
    if (!isRecord(item) || typeof item.org !== 'string' || typeof item.role !== 'string') {
      throw Error('Invalid organization projection')
    }
    return { org: item.org, role: item.role }
  })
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

function narrowEnterpriseDetail(raw: unknown): {
  name: string
  admin: boolean
  links: Array<{ org: string; active: boolean; id: string | null }>
  teams: Array<string>
  owners: Array<{ user: string; label: string }>
  policy: {
    allowInternalRepositories: boolean
    allowOutsideCollaborators: boolean
    maxBasePermission: 'none' | 'read' | 'write'
  }
} {
  if (
    !isRecord(raw) ||
    typeof raw.name !== 'string' ||
    typeof raw.admin !== 'boolean' ||
    !Array.isArray(raw.links) ||
    !Array.isArray(raw.teams) ||
    !raw.teams.every((team) => typeof team === 'string')
  ) {
    throw Error('Invalid enterprise projection')
  }
  const links = raw.links.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.org !== 'string' ||
      typeof item.active !== 'boolean' ||
      (item.id !== null && typeof item.id !== 'string')
    ) {
      throw Error('Invalid enterprise affiliation projection')
    }
    return { org: item.org, active: item.active, id: item.id }
  })
  const owners = Array.isArray(raw.owners)
    ? raw.owners.flatMap((item) => {
        if (isRecord(item) && typeof item.user === 'string' && typeof item.label === 'string') {
          return [{ user: item.user, label: item.label }]
        }
        return []
      })
    : []
  const rawPolicy = isRecord(raw.policy) ? raw.policy : {}
  const maxBasePermission: 'none' | 'read' | 'write' =
    rawPolicy.maxBasePermission === 'none' ||
    rawPolicy.maxBasePermission === 'read' ||
    rawPolicy.maxBasePermission === 'write'
      ? rawPolicy.maxBasePermission
      : 'write'
  const policy = {
    allowInternalRepositories:
      typeof rawPolicy.allowInternalRepositories === 'boolean'
        ? rawPolicy.allowInternalRepositories
        : true,
    allowOutsideCollaborators:
      typeof rawPolicy.allowOutsideCollaborators === 'boolean'
        ? rawPolicy.allowOutsideCollaborators
        : true,
    maxBasePermission,
  }
  return { name: raw.name, admin: raw.admin, links, teams: raw.teams, owners, policy }
}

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
  const context: { actor?: string; step?: 'inspect' | 'track' } = {}
  const execute = (phase: 'accept' | 'start' | 'finish') =>
    executeWorkspace(key, input, phase, context)
  const first = await execute('accept')
  if (!isRecord(first) || first.pending !== true || input.op !== 'actions' || !context.actor)
    return first
  try {
    await execute('start')
    return await execute('finish')
  } catch {
    const actor = context.actor
    return firebaseTransaction(async (db, tx) => {
      const actions = actionsStore(db, tx)
      const repoKey = input.repositoryId
      const req = payload as { requestId: string }
      if (!repoKey) throw Error('Denied')
      const run = await actions.run(repoKey, req.requestId)
      if (!run || run.event || run.actor !== actor) throw Error('Denied')
      if (run.status !== 'completed') {
        const now = Date.now()
        actions.put(repoKey, {
          ...run,
          status: 'completed',
          ended: now,
          conclusion: 'failure',
          reason:
            context.step === 'track' ? '請確認負責人資格及寫入權限' : '請確認版本、權限與來源',
          failure: context.step ?? 'inspect',
        })
        actions.audit(
          repoKey,
          actor,
          'failed:' + (context.step ?? 'inspect'),
          now,
          { id: run.flow.id, revision: run.flow.revision, generation: run.generation },
          run.id,
        )
      }
      return { runId: run.id }
    })
  }
}

async function executeWorkspace(
  key: string,
  input: WorkspaceInput,
  phase: 'accept' | 'start' | 'finish',
  context: { actor?: string; step?: 'inspect' | 'track' },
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
      const emitIssue = (event: IssueActivityEvent) => {
        pendingIssueEvents.push(event)
      }
      const emitDiscussion = (event: DiscussionActivityEvent) => {
        pendingDiscussionEvents.push(event)
      }

      const approvalCheck =
        (owner: { kind: 'personal' | 'organization'; targetId: string }, repoKey: string) =>
        async (by: string, scope: string) => {
          if (!(await eligible(by))) return false
          try {
            const current = await anyRepositoryAccess(
              repositories,
              access,
              by,
              enterpriseScope,
            )(owner.kind, owner.targetId, input.repo ?? '')
            return (
              current.repositoryId === repoKey &&
              current.approvalScope === scope &&
              !!current.canApproveActions
            )
          } catch (error) {
            if (error instanceof Error && error.message === 'Denied') return false
            throw error
          }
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
        if ('pending' in answer) context.actor = actor
        if ('error' in answer && phase !== 'accept') throw Error('Denied')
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

      if (op === 'directorySearch') {
        if (typeof input.search !== 'string' || !input.search.trim() || input.search.length > 80)
          throw Error('Invalid search')
        const term = input.search.trim().toLowerCase().replace(/^@/, '')
        if (!term) return { people: [], teams: [] }
        const teams: Array<{ org: string; team: string }> = []
        const people = new Set<string>()
        const visited = new Set<string>()
        const memberships = []
        let after = ''
        for (;;) {
          const page = narrowOrgMemberships(await organizations.list('userId', actor, after))
          memberships.push(...page)
          if (page.length < 25) break
          after = page[24].org + '_' + actor
        }
        for (const { org } of memberships) {
          const visible = narrowTeams(
            await govern(organizations, actor, { op: 'team', org, action: 'list' }, eligible),
          )
          for (const { team } of visible)
            if ((org + '/' + team).includes(term)) teams.push({ org, team })
          let cursor = ''
          for (;;) {
            const members = await organizations.list('org', org, cursor)
            const unique = members.filter(({ userId }) => !visited.has(userId))
            const active = await Promise.all(
              unique.map(({ userId }) => {
                visited.add(userId)
                return loadCurrentAccountView(accounts, userId)
              }),
            )
            for (const member of active) {
              if (member?.handle?.includes(term)) people.add(member.handle)
            }
            if (members.length < 25) break
            cursor = org + '_' + members[24].userId
          }
        }
        return { people: [...people].sort(), teams }
      }
      if (op === 'home') {
        const account = await accounts.load(accountId(actor))
        const orgs = narrowOrgMemberships(await organizations.list('userId', actor, ''))
        const personalRepos = narrowRepos(
          await repository(
            repositories,
            access,
            actor,
            { action: 'list', kind: 'personal', ownerId: actor },
            eligible,
            enterpriseScope,
          ),
        )
        const sharedRepos = narrowRepos(
          await repository(
            repositories,
            access,
            actor,
            { action: 'shared' },
            eligible,
            enterpriseScope,
          ),
        )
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
        ).map(({ number, title, closed }) => ({ number, title, closed }))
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
          personalProjects,
          enterprises: enterpriseList,
        }
      }

      if (op === 'owner') {
        const resolved = await directory.resolveOwner(input.owner)
        if (resolved.kind === 'personal') {
          const isSelf = resolved.targetId === actor
          const repos = narrowRepos(
            await repository(
              repositories,
              access,
              actor,
              { action: 'list', kind: 'personal', ownerId: resolved.targetId },
              eligible,
              enterpriseScope,
            ),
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
            : []
          return {
            kind: 'user' as const,
            profile: (await accounts.load(accountId(resolved.targetId)))?.profile,
            handle: resolved.slug,
            isSelf,
            repos: repos.map((r) => ({ name: r.name, permission: r.permission })),
            projects: proj,
          }
        }
        const orgRecord = await organizations.load(login(resolved.targetId))
        const role = await access.role(resolved.targetId, actor)
        if (!orgRecord || !role) throw Error('Denied')
        const repos = narrowRepos(
          await repository(
            repositories,
            access,
            actor,
            { action: 'list', kind: 'organization', ownerId: resolved.targetId },
            eligible,
            enterpriseScope,
          ),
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
        let memberCount = 0
        let memberCursor = ''
        for (;;) {
          const page = await organizations.list('org', resolved.targetId, memberCursor)
          memberCount += page.length
          if (page.length < 25) break
          memberCursor = resolved.targetId + '_' + page[24].userId
        }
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
          canAdmin: role === 'owner',
          basePermission: orgRecord.basePermission ?? 'none',
          memberCount,
          repos: repos.map((r) => ({ name: r.name, permission: r.permission })),
          teams,
          projects: proj,
        }
      }

      if (op === 'star') {
        if (typeof input.active !== 'boolean' || !input.repo) throw Error('Invalid star')
        const owner = await directory.resolveOwner(input.owner)
        const { repositoryId } = await repoAccess(owner.kind, owner.targetId, input.repo)
        await repositories.setStar(actor, repositoryId, input.active, now)
        return { starred: input.active }
      }
      if (op === 'weeklyTrending' || op === 'recommendedRepos') {
        const stars = op === 'recommendedRepos' ? await repositories.starsBy(actor) : undefined
        if (stars && !stars.size) return { items: [] }
        const visible = await accessibleRepositories(repositories, access, actor, enterpriseScope)()
        const totals = stars
          ? new Map<string, { count: number; latest: number }>()
          : await repositories.weeklyStars(
              visible.map((repo) => repo.repositoryId),
              now,
            )
        if (stars) {
          for (const repo of visible) {
            const time = stars.get(repo.repositoryId)
            if (time === undefined) continue
            const prior = totals.get(repo.owner)
            totals.set(repo.owner, {
              count: (prior?.count ?? 0) + 1,
              latest: Math.max(prior?.latest ?? 0, time),
            })
          }
        }
        const top = visible
          .flatMap((repo) => {
            if (stars && (repo.archived || stars.has(repo.repositoryId))) return []
            const stats = totals.get(stars ? repo.owner : repo.repositoryId)
            return stats ? [{ repo, ...stats }] : []
          })
          .sort(
            (a, b) =>
              b.count - a.count ||
              b.latest - a.latest ||
              a.repo.repositoryId.localeCompare(b.repo.repositoryId),
          )
          .slice(0, stars ? 5 : 10)
        const items = await Promise.all(
          top.map(async ({ repo, count }) => ({
            owner:
              repo.ownerKind === 'personal'
                ? ((await accounts.load(accountId(repo.ownerId)))?.handle ?? repo.ownerId)
                : repo.ownerId,
            name: repo.name,
            ...(stars ? {} : { count }),
          })),
        )
        return { items }
      }
      if (op === 'followOrganization') {
        if (typeof input.active !== 'boolean' || typeof input.org !== 'string')
          throw Error('Invalid follow')
        const org = login(input.org)
        if (input.active && (!(await access.role(org, actor)) || !(await organizations.load(org))))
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
            if (!(await access.role(org, actor))) return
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
            owner:
              repo.ownerKind === 'personal'
                ? ((await accounts.load(accountId(repo.ownerId)))?.handle ?? repo.ownerId)
                : repo.ownerId,
          })),
        )
        return {
          items: [...items, ...posts].sort((a, b) => b.createdAt - a.createdAt).slice(0, 20),
        }
      }
      if (op === 'stars') {
        const ids = await repositories.starsBy(actor)
        if (!ids.size) return []
        const visible = await accessibleRepositories(repositories, access, actor, enterpriseScope)()
        return Promise.all(
          visible
            .filter((item) => ids.has(item.repositoryId))
            .map(async ({ ownerKind, ownerId, name, permission }) => ({
              owner:
                ownerKind === 'personal'
                  ? ((await accounts.load(accountId(ownerId)))?.handle ?? ownerId)
                  : ownerId,
              name,
              permission,
            })),
        )
      }
      if (op === 'repo') {
        const repoResult = await handleCollaborationWorkspace(
          {
            repositories,
            access,
            enterpriseScope,
            eligible,
            directory,
            organizationTeams: async (org) =>
              (await organizations.teams(org).all()).map((team) => team.team),
            enterpriseTeams: async (org) => {
              const link = await enterprises.link(org)
              return link?.active ? enterprises.teams(link.enterprise) : []
            },
          },
          actor,
          { ...input, op },
        )
        if ('ownerId' in repoResult) {
          const { repositoryId, ownerId, ...publicRepo } = repoResult
          const canViewProjects =
            publicRepo.ownerKind === 'personal'
              ? ownerId === actor
              : Boolean(await access.role(ownerId, actor))
          const direct = new Set(publicRepo.grants.map((g) => g.type + ':' + g.target))
          const { teams, enterpriseTeams } = publicRepo.grantChoices
          const members: Array<{ userId: string; label: string }> = []
          if (
            publicRepo.ownerKind === 'organization' &&
            publicRepo.canAdmin &&
            canViewProjects &&
            !publicRepo.archived
          ) {
            let cursor = ''
            for (;;) {
              const page = await organizations.list('org', ownerId, cursor)
              const candidates = page.filter(
                (m) => m.role === 'member' && m.userId !== actor && !direct.has('user:' + m.userId),
              )
              const choices = await Promise.all(
                candidates.map(async ({ userId }) =>
                  (await eligible(userId))
                    ? { userId, label: await directory.displayUser(userId) }
                    : null,
                ),
              )
              members.push(...choices.filter((m) => m !== null))
              if (page.length < 25) break
              cursor = ownerId + '_' + page[24].userId
            }
          }
          const [repoSubs, issueItems, discussionItems, projectItems] = await Promise.all([
            notifications.listSubscriptionsForRepository(repositoryId),
            issues.list(repositoryId),
            discussions.list(repositoryId),
            canViewProjects ? projects.list(publicRepo.ownerKind, ownerId) : Promise.resolve(null),
          ])
          return {
            ...publicRepo,
            grantChoices: {
              members,
              teams: teams.filter((t) => !direct.has('team:' + t)),
              enterpriseTeams: enterpriseTeams.filter((t) => !direct.has('enterprise:' + t)),
            },
            ...(publicRepo.canAdmin ? { repositoryId } : {}),
            ...(await repositories.starSummary(actor, repositoryId)),
            subscription: repoSubs.find((item) => item.accountId === actor)?.state ?? null,
            counts: {
              issues: issueItems.filter((item) => item.state === 'open').length,
              discussions: discussionItems.length,
              ...(projectItems !== null ? { projects: projectItems.length } : {}),
              watchers: repoSubs.filter((item) => item.state === 'watching').length,
            },
          }
        }
        return repoResult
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
          if ((await access.role(scopeId, actor)) !== 'owner') {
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

      if (op === 'enterprise') {
        const enterpriseResult = await handleEnterpriseWorkspace(
          { enterprises, access, eligible, directory },
          actor,
          input,
        )
        if (input.action === 'details' && typeof input.enterprise === 'string') {
          const detail = narrowEnterpriseDetail(enterpriseResult)
          const enterpriseSlug = input.enterprise.trim().toLowerCase()
          const allLinks = await enterprises.links(enterpriseSlug)
          const activeLinks = allLinks.filter((l) => l.active)
          const myOrgs = await access.organizations(actor)
          const isInsider = activeLinks.some((l) => myOrgs.includes(l.org))
          const internalRepos = isInsider
            ? (await Promise.all(activeLinks.map((l) => repositories.internal(l.id))))
                .flat()
                .map((r) => ({
                  owner: r.owner.replace(/^organization:/, ''),
                  name: r.name,
                  description: r.description,
                }))
            : []
          return { ...detail, internalRepos }
        }
        return enterpriseResult
      }

      throw Error('Unknown workspace operation')
    },
  )

  if (enqueuedCount > 0)
    await drainOutboxAfterCommit(now, 25, input.op === 'milestone' && input.state === 'closed')

  return result
}
