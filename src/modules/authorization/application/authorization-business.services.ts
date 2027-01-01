import { readOnce } from '../../../shared/primitives/snapshot'
import type { Grant, GrantChange, Permission } from './authorization-business.dtos'
import { supportsTeam } from './authorization-business.dtos'
import type { MembershipReader } from '../../membership/contracts'
import { organizationAuthority } from '../domain/authorization-access.policies'

type Directory = {
  assignments: (user: string) => Promise<Array<{ team: string; role: string }>>
  version: (team: string) => Promise<string>
  all: () => Promise<Array<{ team: string }>>
}
type Store = {
  read: () => Promise<{ revision: number; items: Array<Grant> }>
  save: (items: Array<Grant>, revision: number) => void
}
function evaluateBusiness(owner: boolean, items: Array<Grant>, actor: string) {
  function can(permission: Permission, scopes: Array<string> = []) {
    if (owner) return true
    const matches = items.filter((g) => g.permission === permission)
    return (
      matches.some((g) => !g.scope) ||
      (scopes.length > 0 && scopes.every((s) => s && matches.some((g) => g.scope === s)))
    )
  }
  return {
    can,
    canReview: (permission: Permission, scopes: Array<string>, applicant: string, status: string) =>
      status === 'pending' && applicant !== actor && can(permission, scopes),
    any: (permission: Permission) => owner || items.some((g) => g.permission === permission),
    salaries: can('compensation.manage') || can('compensation.approve'),
    payroll: can('payroll.manage') || can('payroll.approve') || can('finance.pay'),
  }
}

export async function businessAccess(
  org: string,
  actor: string,
  access: MembershipReader,
  teams: Directory,
  store: Store,
  eligible: (user: string) => Promise<boolean>,
  label: (user: string) => Promise<string>,
) {
  const { canAdmin, canRead } = await organizationAuthority(access, org, actor)
  if (!canRead || !(await eligible(actor))) throw Error('Denied')
  const teamKey = readOnce(teams.version)
  const current = readOnce(async (user) =>
    (await eligible(user)) ? access.membership(org, user) : null,
  )
  async function userKey(user: string) {
    const revision = await current(user)
    return revision ? user + '@' + revision : ''
  }
  async function activeGrants() {
    if (canAdmin) return []
    const { items } = await store.read()
    const key = await userKey(actor)
    if (!key) return []
    const roles = new Map<string, string>()
    if (items.some((g) => g.kind !== 'user')) {
      for (const r of await teams.assignments(actor)) roles.set(r.team, r.role)
    }
    const live = await Promise.all(
      items.map(async (g) => {
        if (g.kind === 'user') {
          if (g.subject !== key) return false
        } else {
          const team = g.subject.split('@')[0]
          const role = roles.get(team)
          if (
            !role ||
            (g.kind === 'maintainer' && role !== 'maintainer') ||
            (await teamKey(team)) !== g.subject
          )
            return false
        }
        return !g.scope || g.scope === (await teamKey(g.scope.split('@')[0]))
      }),
    )
    return items.filter((_, i) => live[i])
  }
  const rights = evaluateBusiness(canAdmin, await activeGrants(), actor)
  async function view() {
    if (!canAdmin || !access.staffing) throw Error('Denied')
    const state = await store.read()
    const choices = await Promise.all(
      (await teams.all()).map(async (t) => ({ key: await teamKey(t.team), label: t.team })),
    )
    const users = await Promise.all(
      (await access.staffing(org)).map(async (user) => ({
        key: await userKey(user),
        label: await label(user),
      })),
    )
    return { ...state, users: users.filter((u) => u.key), teams: choices }
  }
  async function change(input: GrantChange) {
    if (!canAdmin) throw Error('Denied')
    const state = await store.read()
    if (state.revision !== input.revision) throw Error('Stale grants')
    const g = input.grant
    const items = state.items.filter(
      (v) =>
        v.subject !== g.subject ||
        v.permission !== g.permission ||
        v.scope !== g.scope ||
        v.kind !== g.kind,
    )
    if (input.operation === 'grant') {
      const name = g.subject.split('@')[0]
      const subject = g.kind === 'user' ? await userKey(name) : await teamKey(name)
      if (
        !subject ||
        subject !== g.subject ||
        items.length !== state.items.length ||
        (g.scope &&
          (!supportsTeam(g.permission) || g.scope !== (await teamKey(g.scope.split('@')[0])))) ||
        (g.kind === 'maintainer' && g.scope !== g.subject)
      )
        throw Error('Invalid grant')
      items.push(g)
    } else if (items.length === state.items.length) throw Error('Unknown grant')
    const revision = state.revision + 1
    store.save(items, revision)
    return { revision }
  }
  return { ...rights, current, teamKey, view, change }
}
