import type { Grant, GrantChange, Permission } from './authorization-business.dtos'
import { teamPermissions } from './authorization-business.dtos'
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
function evaluateBusiness(owner: boolean, items: Array<Grant>) {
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
    canReview: (
      permission: Permission,
      scopes: Array<string>,
      applicant: string,
      actor: string,
      status: string,
    ) => status === 'pending' && applicant !== actor && can(permission, scopes),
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
  const versions = new Map<string, Promise<string>>()
  function teamKey(team: string) {
    const known = versions.get(team)
    if (known) return known
    const key = teams.version(team)
    versions.set(team, key)
    return key
  }
  async function userKey(user: string) {
    const revision = await access.membership(org, user)
    return revision && (await eligible(user)) ? user + '@' + revision : ''
  }
  const state = await store.read()
  async function grantsFor(user: string) {
    const key = await userKey(user)
    if (!key) return []
    const roles = new Map<string, string>()
    if (state.items.some((g) => g.kind !== 'user'))
      await Promise.all(
        (await teams.assignments(user)).map(async (r) => {
          const id = await teamKey(r.team)
          if (id) roles.set(id, r.role)
        }),
      )
    return state.items.filter((g) =>
      g.kind === 'user'
        ? g.subject === key
        : g.kind === 'team'
          ? roles.has(g.subject)
          : roles.get(g.subject) === 'maintainer',
    )
  }
  const candidates = canAdmin ? [] : await grantsFor(actor)
  const live = await Promise.all(
    candidates.map(async (g) => !g.scope || g.scope === (await teamKey(g.scope.split('@')[0]))),
  )
  const rights = evaluateBusiness(
    canAdmin,
    candidates.filter((_, i) => live[i]),
  )
  async function view() {
    if (!canAdmin || !access.staffing) throw Error('Denied')
    const users = await Promise.all(
      (await access.staffing(org)).map(async (user) => ({
        key: await userKey(user),
        label: await label(user),
      })),
    )
    const choices = await Promise.all(
      (await teams.all()).map(async (t) => ({ key: await teamKey(t.team), label: t.team })),
    )
    const others = await Promise.all(
      users
        .filter((u) => u.key && !u.key.startsWith(actor + '@'))
        .map(async (u) => {
          const user = u.key.split('@')[0]
          return evaluateBusiness(
            (await organizationAuthority(access, org, user)).canAdmin,
            await grantsFor(user),
          )
        }),
    )
    const uncovered = (
      [
        'leave.approve',
        'timesheet.approve',
        'compensation.approve',
        'payroll.approve',
        'finance.pay',
      ] as const
    ).filter((p) => !others.some((r) => r.can(p)))
    return { ...state, users: users.filter((u) => u.key), teams: choices, uncovered }
  }
  async function change(input: GrantChange) {
    if (!canAdmin) throw Error('Denied')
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
      const current = g.kind === 'user' ? await userKey(name) : await teamKey(name)
      if (
        !current ||
        current !== g.subject ||
        items.length !== state.items.length ||
        (g.scope &&
          (!teamPermissions.includes(g.permission) ||
            g.scope !== (await teamKey(g.scope.split('@')[0])))) ||
        (g.kind === 'maintainer' && g.scope !== g.subject)
      )
        throw Error('Invalid grant')
      items.push(g)
    } else if (items.length === state.items.length) throw Error('Unknown grant')
    const revision = state.revision + 1
    store.save(items, revision)
    return { revision }
  }
  return { ...rights, teamKey, view, change }
}
