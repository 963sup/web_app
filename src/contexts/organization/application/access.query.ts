import { login } from '../domain/login.vo'
import { ancestry } from '../domain/team.aggregate'
import type { Registry } from '../domain/organization.repository'
import type { OrganizationAccess } from '../contracts/access.query.contract'

export function accessQuery(repo: Registry): OrganizationAccess {
  return {
    scope: login,
    async role(org, user) {
      return (await repo.member(org, user))?.role ?? null
    },
    async team(org, slug) {
      return (await repo.teams(org).find(login(slug)))?.team ?? null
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
