import { login, teamSlug } from '../domain/organization-login.value-objects'
import { ancestry, permits } from '../domain/organization-team.aggregates'
import type { Registry } from '../domain/organization-organization.repositories'
import type { OrganizationAccess } from '../ports/organization-access.ports'

export function accessQuery(repo: Registry): OrganizationAccess {
  return {
    scope: login,
    async staffing(org) {
      return { users: await organizationUsers(repo, org), teams: await teamNames(repo, org) }
    },
    async generation(org, slug) {
      return (await repo.teams(org).generation?.(teamSlug(slug))) ?? null
    },
    async membership(org, user) {
      const m = await repo.member(org, user)
      return m ? (m.revision ?? 'original') : null
    },
    async organizations(user) {
      return (await memberships(repo, user)).map((m) => m.org)
    },
    async role(org, user) {
      return (await repo.member(org, user))?.role ?? null
    },
    async team(org, slug) {
      return (await repo.teams(org).find(teamSlug(slug)))?.team ?? null
    },
    async governance(org, user) {
      const record = await repo.load(login(org))
      if (!record) throw Error('Missing organization')
      const member = await this.membership(org, user)
      const teams = member && record.allocations?.length ? await this.teams(org, user) : []
      const sources = (record.allocations ?? [])
        .filter((a) =>
          a.kind === 'user'
            ? a.target === user && a.membership === member
            : teams.includes(a.target),
        )
        .map((a) => ({ kind: a.kind, target: a.target, level: a.role }))
      return {
        sources,
        assignments: (record.allocations ?? []).map((a) => ({
          kind: a.kind,
          target: a.target,
          level: a.role,
        })),
        limits: record.limits ?? [],
        readIssues: record.readIssues === true,
      }
    },
    async basePermission(org) {
      return (await repo.load(login(org)))?.basePermission ?? 'none'
    },
    async teams(org, user) {
      const store = repo.teams(org)
      const names = new Set<string>()
      const cache = new Map<string, string>()
      async function parent(id: string) {
        if (!cache.has(id)) {
          const node = await store.find(id)
          if (!node) throw Error('Missing team')
          cache.set(id, node.parent)
        }
        return cache.get(id) ?? ''
      }
      for (const entry of await store.assignments(user)) {
        names.add(entry.team)
        for (const id of await ancestry(parent, entry.team, await parent(entry.team))) names.add(id)
      }
      return [...names]
    },
  }
}

export async function canManageOrganization(
  access: OrganizationAccess,
  org: string,
  actor: string,
) {
  return (await organizationAuthority(access, org, actor)).canAdmin
}

export async function organizationAuthority(
  access: OrganizationAccess,
  org: string,
  actor: string,
) {
  const role = await access.role(access.scope(org), actor)
  return { role, canRead: !!role, canAdmin: role === 'owner' }
}

export async function teamAuthority(
  repo: Registry,
  access: OrganizationAccess,
  org: string,
  team: string,
  actor: string,
) {
  const { role, canAdmin: isOwner } = await organizationAuthority(access, org, actor)
  if (!role) throw Error('Denied')
  const direct = isOwner ? undefined : await repo.teams(org).direct(team, actor)
  return {
    canManage: permits(role, direct?.role, 'add'),
    canDelete: async (empty: boolean) =>
      empty && permits(role, direct?.role, 'delete') && !(await repo.teams(org).hasChildren(team)),
    memberActions(this: void, previous: 'member' | 'maintainer') {
      const op: 'promote' | 'demote' = previous === 'maintainer' ? 'demote' : 'promote'
      return {
        canDrop: permits(role, direct?.role, 'drop', previous),
        roleAction: permits(role, direct?.role, op, previous) ? op : null,
      }
    },
  }
}

export async function requireManagedOrganization(
  repo: Registry,
  access: OrganizationAccess,
  actor: string,
  raw: string,
  rawTeam?: string,
) {
  const org = login(raw)
  if (!(await repo.load(org))) throw Error('Not found')
  if (rawTeam === undefined) {
    if (!(await canManageOrganization(access, org, actor))) throw Error('ADMIN_REQUIRED')
    return { org }
  }
  const team = teamSlug(rawTeam)
  if (!(await repo.teams(org).find(team))) throw Error('Not found')
  if (!(await teamAuthority(repo, access, org, team, actor)).canManage)
    throw Error('ADMIN_REQUIRED')
  return { org, team }
}

async function* membershipPages(repo: Registry, field: 'userId' | 'org', value: string) {
  let cursor = ''
  for (;;) {
    const page = await repo.list(field, value, cursor)
    yield page
    if (page.length < 25) return
    const last = page[page.length - 1]
    cursor = last.org + '_' + last.userId
  }
}

export async function memberCount(repo: Registry, org: string) {
  let count = 0
  for await (const page of membershipPages(repo, 'org', org)) count += page.length
  return count
}

export async function grantCandidates(
  repo: Registry,
  org: string,
  actor: string,
  excluded: ReadonlySet<string>,
  eligible: (id: string) => Promise<boolean>,
  display: (id: string) => Promise<string>,
) {
  const members = []
  for await (const page of membershipPages(repo, 'org', org)) {
    const candidates = page.filter(
      (m) => m.role === 'member' && m.userId !== actor && !excluded.has(m.userId),
    )
    const choices = await Promise.all(
      candidates.map(async ({ userId }) =>
        (await eligible(userId)) ? { userId, label: await display(userId) } : null,
      ),
    )
    members.push(...choices.filter((m) => m !== null))
  }
  return members
}

export async function searchDirectory(
  repo: Registry,
  actor: string,
  search: unknown,
  currentHandle: (id: string) => Promise<string | null | undefined>,
) {
  if (typeof search !== 'string' || !search.trim() || search.length > 80)
    throw Error('Invalid search')
  const term = search.trim().toLowerCase().replace(/^@/, '')
  const teams: Array<{ org: string; team: string }> = []
  const people = new Set<string>(),
    visited = new Set<string>()
  if (!term) return { people: [], teams }
  for (const { org } of await memberships(repo, actor)) {
    if (!(await repo.load(login(org)))) throw Error('Denied')
    for (const { team } of await repo.teams(org).all())
      if ((org + '/' + team).includes(term)) teams.push({ org, team })
    for await (const page of membershipPages(repo, 'org', org)) {
      const handles = await Promise.all(
        page.flatMap(({ userId }) => {
          if (visited.has(userId)) return []
          visited.add(userId)
          return [currentHandle(userId)]
        }),
      )
      for (const handle of handles) if (handle?.includes(term)) people.add(handle)
    }
  }
  return { people: [...people].sort(), teams }
}

export async function memberships(repo: Registry, user: string) {
  const result = []
  for await (const page of membershipPages(repo, 'userId', user))
    for (const { org, role } of page) result.push({ org, role })
  return result
}

export async function teamNames(repo: Registry, org: string) {
  return (await repo.teams(org).all()).map((t) => t.team)
}

export async function assertOrganizationOwnerCoverage(
  organizations: Registry,
  userId: string,
  eligible: (id: string) => Promise<boolean>,
) {
  const access = accessQuery(organizations)
  for (const orgSlug of await access.organizations(userId)) {
    if (!(await canManageOrganization(access, orgSlug, userId))) continue
    let otherActive = false
    let cursor = ''
    for (;;) {
      const page = await organizations.list('org', orgSlug, cursor)
      for (const member of page) {
        if (
          member.userId !== userId &&
          member.role === 'owner' &&
          (await eligible(member.userId))
        ) {
          otherActive = true
          break
        }
      }
      if (otherActive || page.length < 25) break
      cursor = orgSlug + '_' + page[24].userId
    }
    if (!otherActive) throw Error('Last active owner')
  }
}

export async function organizationUsers(repo: Registry, org: string) {
  const users: Array<string> = []
  for await (const page of membershipPages(repo, 'org', org))
    users.push(...page.map((m) => m.userId))
  return users
}
