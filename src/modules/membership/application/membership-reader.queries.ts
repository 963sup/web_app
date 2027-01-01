import { login } from '../../../shared/kernel/organization-id'
import type { OrganizationId } from '../../../shared/kernel/organization-id'
import { canonicalSlug as teamSlug } from '../../../shared/primitives/values'
import type { TeamDirectory } from '../../team/contracts'
import type { MembershipReader, OrganizationSettings } from '../ports/membership-reader.ports'
import type { MembershipStore } from '../ports/membership-store.ports'
import {
  membershipPages,
  memberships,
  organizationUsers,
} from '../domain/membership-directory.services'

type Source = TeamDirectory &
  MembershipStore & { load: (org: OrganizationId) => Promise<OrganizationSettings | undefined> }
export function membershipReader(repo: Source): MembershipReader {
  const inherited = new Map<string, Promise<Array<string>>>()
  return {
    scope: login,
    async staffing(org) {
      return organizationUsers(repo, org)
    },
    async membership(org, user) {
      const m = await repo.member(org, user)
      return m?.revision ?? null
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
    async settings(org) {
      const record = await repo.load(login(org))
      if (!record) throw Error('Missing organization')
      return {
        basePermission: record.basePermission ?? 'none',
        readIssues: record.readIssues === true,
        limits: record.limits ?? [],
        allocations: record.allocations ?? [],
      }
    },
    async teams(org, user) {
      const key = org + ':' + user
      let result = inherited.get(key)
      if (!result) {
        result = resolveTeams(org, user)
        inherited.set(key, result)
      }
      return result
    },
  }
  async function resolveTeams(org: string, user: string) {
    if (!(await repo.member(org, user))) return []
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
      for (const id of await repo.ancestry(parent, entry.team, await parent(entry.team)))
        names.add(id)
    }
    return [...names]
  }
}

export async function searchDirectory(
  repo: Source,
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
