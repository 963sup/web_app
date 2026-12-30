import { login, teamSlug } from '../domain/organization-login.value-objects'
import { ancestry } from '../domain/organization-team.aggregates'
import type { Registry } from '../domain/organization-organization.repositories'
import type { OrganizationAccess } from '../ports/organization-access.ports'

export function accessQuery(repo: Registry): OrganizationAccess {
  return {
    scope: login,
    async membership(org, user) {
      const m = await repo.member(org, user)
      return m ? (m.revision ?? 'original') : null
    },
    async organizations(user) {
      const result: Array<string> = []
      let cursor = ''
      for (;;) {
        const page = await repo.list('userId', user, cursor)
        for (const m of page) result.push(m.org)
        if (page.length < 25) return result
        cursor = page[24].org + '_' + user
      }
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

export async function directTeamRole(
  repo: Registry,
  org: string,
  team: string,
  user: string,
): Promise<'member' | 'maintainer' | null> {
  const entry = await repo.teams(login(org)).direct(teamSlug(team), user)
  return entry?.role ?? null
}

export async function canManageDirectTeam(
  repo: Registry,
  access: OrganizationAccess,
  org: string,
  team: string,
  actor: string,
) {
  if ((await access.role(org, actor)) === 'owner') return true
  return (await repo.teams(org).direct(team, actor))?.role === 'maintainer'
}
