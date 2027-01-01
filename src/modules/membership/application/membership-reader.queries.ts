import { login } from '../../../shared/kernel/organization-id'
import type { OrganizationId } from '../../../shared/kernel/organization-id'
import { canonicalSlug as teamSlug } from '../../../shared/primitives/values'
import { effective } from '../domain/membership-team.services'
import type { MembershipReader, OrganizationSettings } from '../ports/membership-reader.ports'
import type { MembershipStore } from '../ports/membership-store.ports'
import {
  membershipPages,
  memberships,
  organizationUsers,
} from '../domain/membership-directory.services'

type Source = {
  teams: (org: string) => {
    find: (id: string) => Promise<{ team: string; parent: string } | undefined>
    all: () => Promise<Array<{ team: string }>>
    assignments: (user: string) => Promise<Array<{ team: string; role: 'member' | 'maintainer' }>>
  }
} & MembershipStore & { load: (org: OrganizationId) => Promise<OrganizationSettings | undefined> }
export function membershipReader(repo: Source): MembershipReader {
  const byOrg = new Map<string, Promise<Array<string>>>()
  const byUser = new Map<string, Promise<Array<string>>>()
  const inherited = new Map<string, Promise<Array<string>>>()
  return {
    scope: login,
    staffing(org) {
      const users = byOrg.get(org) ?? organizationUsers(repo, org)
      byOrg.set(org, users)
      return users
    },
    async membership(org, user) {
      return (await repo.member(org, user))?.revision ?? null
    },
    organizations(user) {
      let orgs = byUser.get(user)
      if (!orgs) {
        orgs = memberships(repo, user).then((rows) => rows.map((m) => m.org))
        byUser.set(user, orgs)
      }
      return orgs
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
      return record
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
    const parents = new Map<string, string>()
    async function parent(id: string) {
      const cached = parents.get(id)
      if (cached !== undefined) return cached
      const node = await store.find(id)
      if (node) parents.set(id, node.parent)
      return node?.parent
    }
    const roles = await effective(parent, await store.assignments(user))
    return [...roles.keys()]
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
