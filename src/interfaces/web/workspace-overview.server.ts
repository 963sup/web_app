import { pendingWork } from './time.server'
import { listTeams } from '../../modules/team/server'
import { socialStore } from '../../modules/social/server'
import {
  notificationStore as notificationRepository,
  unreadNotifications,
} from '../../modules/notifications/server'
import { listProjects, projectStore } from '../../modules/project/server'
import { discussionStore } from '../../modules/discussions/server'
import {
  accessibleRepositories,
  homeRepositories,
  ownerRepositories,
} from '../../modules/collaboration/server'
import { myEnterprises } from '../../modules/enterprise/server'
import { accountId } from '../../modules/identity/server'
import { memberCount, memberships } from '../../modules/membership/server'
import { organizationAuthority } from '../../modules/authorization/server'
import { login } from '../../modules/organization/server'
import { repositoryAccess } from './workspace-access.server'
import type { WorkspaceRequest } from './workspace-contract'
import type { WorkspaceContext, WorkspaceTransaction } from './workspace-context.server'

export async function dispatchOverview(
  transaction: WorkspaceTransaction,
  { actor, now }: WorkspaceContext,
  input: Extract<WorkspaceRequest, { op: 'approvalQueue' | 'home' | 'owner' | 'activityFeed' }>,
) {
  const { op } = input
  const context = repositoryAccess(transaction, actor)
  const {
    business,
    accounts,
    organizations,
    repositories,
    enterprises,
    access,
    enterpriseScope,
    repoAccess,
    directory,
    ownerHandle,
  } = context

  if (op === 'approvalQueue') {
    const orgs = await memberships(organizations, actor)
    return {
      approvals: await pendingWork(
        transaction,
        context,
        actor,
        now,
        orgs.map((o) => o.org),
      ),
    }
  }
  if (op === 'home') {
    const projects = projectStore(...transaction)
    const notifications = notificationRepository(...transaction)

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
    const [{ projects: personal }, enterpriseList, { unreadCount }] = await Promise.all([
      listProjects(projects, access, actor, 'personal', actor),
      myEnterprises(enterprises, access, actor),
      unreadNotifications(notifications, repoAccess, actor),
    ])
    const personalProjects = personal.map(({ number, title, closed }) => ({
      number,
      title,
      closed,
    }))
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
      approvals: await pendingWork(
        transaction,
        context,
        actor,
        now,
        orgs.map((o) => o.org),
      ),
      unreadNotifications: unreadCount,
      organizations: orgs,
      ...homeRepos,
      personalProjects,
      enterprises: enterpriseList,
    }
  }

  if (op === 'owner') {
    const projects = projectStore(...transaction)

    async function ownerProjects(kind: 'personal' | 'organization', id: string) {
      const result = await listProjects(projects, access, actor, kind, id)
      return {
        canCreate: result.canCreate,
        projects: result.projects.map(({ number, title, description, closed }) => ({
          number,
          title,
          description,
          closed,
        })),
      }
    }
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
        ? await ownerProjects(resolved.kind, resolved.targetId)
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
    const teams = (await listTeams(organizations, { org: orgRecord.org, userId: actor, role })).map(
      ({ team, parent, role: teamRole, owner, staffing }) => ({
        ...(staffing ? { code: staffing.code, name: staffing.name } : {}),
        team,
        parent,
        role: teamRole,
        owner,
      }),
    )
    const proj = await ownerProjects(resolved.kind, resolved.targetId)
    const source = orgRecord.discussionRepositoryId
      ? await repositories.sourceName(orgRecord.org, orgRecord.discussionRepositoryId)
      : undefined
    return {
      ...(source && repos.some((r) => r.name === source) ? { discussionSource: source } : {}),
      kind: 'organization' as const,
      org: orgRecord.org,
      name: orgRecord.name,
      role,
      following: await socialStore(...transaction).followsOrg(actor, orgRecord.org),
      salaries: (await business(orgRecord.org)).salaries,
      payroll: (await business(orgRecord.org)).payroll,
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

  const social = socialStore(...transaction)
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
    ? await discussionStore(...transaction).listByRepositories([...sources.keys()])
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
