import { object } from '../../shared/primitives/schema'
import {
  accessibleRepositories,
  homeRepositories,
  ownerRepositories,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { enterprise } from '../../modules/enterprise/application/enterprise-enterprise.commands'
import { accountId } from '../../modules/identity/domain/identity-account-id.value-objects'
import { notification } from '../../modules/notifications/application/notifications-notification.commands'
import type { WorkspaceRequest } from './workspace-contract'
import {
  memberCount,
  memberships,
  organizationAuthority,
} from '../../modules/organization/application/organization-access.queries'
import { govern } from '../../modules/organization/application/organization-govern.commands'
import { login } from '../../modules/organization/domain/organization-login.value-objects'
import { project } from '../../modules/project/application/project-project.commands'
import type { WorkspaceContext } from './workspace-context.server'

function narrowProjects(raw: unknown) {
  if (!object(raw) || typeof raw.canCreate !== 'boolean' || !Array.isArray(raw.projects))
    throw Error('Invalid project projection')
  const projects = raw.projects.map((item) => {
    if (
      !object(item) ||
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
  if (!object(raw) || typeof raw.unreadCount !== 'number') {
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
      !object(item) ||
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

export async function dispatchOverview(
  {
    accounts,
    organizations,
    repositories,
    enterprises,
    projects,
    sequence,
    discussions,
    notifications,
    social,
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
    | 'accounts'
    | 'organizations'
    | 'repositories'
    | 'enterprises'
    | 'projects'
    | 'sequence'
    | 'discussions'
    | 'notifications'
    | 'social'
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
  input: Extract<WorkspaceRequest, { op: 'home' | 'owner' | 'activityFeed' }>,
) {
  const { op } = input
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
  const threads = sources.size ? await discussions.listByRepositories([...sources.keys()]) : []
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
