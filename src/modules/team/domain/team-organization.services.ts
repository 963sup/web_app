import { canonicalSlug as teamSlug } from '../../../shared/primitives/values'
import { ancestry, effective, permits } from './team-organization.aggregates'
import type { Teams } from './team-organization.repositories'

type Membership = { org: string; userId: string; role: 'owner' | 'member' }
type Registry = {
  teams: (org: string) => Teams
  member: (org: string, user: string) => Promise<unknown>
  list: (field: 'org', org: string, cursor: string) => Promise<Array<{ userId: string }>>
}
export type TeamInput = {
  team?: string
  parent?: string
  action?: string
  target?: string
  cursor?: string
}
export async function listTeams(repo: Registry, self: Membership) {
  const { org, userId, role } = self
  const teams = repo.teams(org)

  const nodes = await teams.all()
  const tree = new Map(nodes.map((n) => [n.team, n.parent]))
  const roles = await effective(
    (id) => Promise.resolve(tree.get(id)),
    await teams.assignments(userId),
  )
  return nodes.map((node) => ({
    ...node,
    role: roles.get(node.team) ?? null,
    owner: role === 'owner',
  }))
}
export async function manageTeam(
  repo: Registry,
  self: Membership,
  input: TeamInput,
  eligible: (id: string) => Promise<boolean>,
) {
  const { org, userId, role } = self
  const teams = repo.teams(org)
  const { action, target = '', cursor = '' } = input
  if (action === 'list') return listTeams(repo, self)
  const team = teamSlug(input.team ?? '')
  const existing = await teams.find(team)
  const changeTree = async (operation: 'create' | 'move' | 'delete') => {
    if (
      !permits(role, undefined, operation) ||
      (operation === 'create' ? existing !== undefined : !existing)
    )
      throw Error('Denied')
    if (operation === 'delete') {
      if (
        existing?.staffing ||
        (await teams.hasChildren(team)) ||
        (await teams.roster(team, '')).length
      )
        throw Error('Team not empty')
      teams.deleteTeam(team)
    } else {
      if (operation === 'move' && typeof input.parent !== 'string') throw Error('Missing parent')
      const parent = input.parent === '' || input.parent === undefined ? '' : teamSlug(input.parent)
      await ancestry(async (id) => (await teams.find(id))?.parent, team, parent)
      teams.save({ ...existing, team, parent })
    }
    return { team }
  }
  if (action === 'create' || action === 'move' || action === 'delete') return changeTree(action)
  if (!existing) throw Error('Missing team')
  if (action === 'candidates') {
    const manager = role === 'owner' ? undefined : await teams.direct(team, userId)
    if (!permits(role, manager?.role, 'add')) throw Error('Denied')
    const candidates: Array<{ userId: string }> = []
    let after = ''
    do {
      const page = await repo.list('org', org, after)
      for (const member of page) {
        if (!(await teams.direct(team, member.userId)) && (await eligible(member.userId)))
          candidates.push({ userId: member.userId })
      }
      after = page.length === 25 ? org + '_' + page[page.length - 1].userId : ''
    } while (after)
    return candidates
  }
  if (action === 'roster') {
    if (cursor !== '' && (typeof cursor !== 'string' || !/^[-a-f0-9]{36}$/.test(cursor)))
      throw Error('Invalid cursor')
    return teams.roster(team, cursor)
  }
  if (action !== 'add' && action !== 'drop' && action !== 'promote' && action !== 'demote')
    throw Error('Unknown action')
  if (typeof target !== 'string' || !/^[-a-f0-9]{36}$/.test(target)) throw Error('Invalid account')
  const manager = role === 'owner' ? undefined : await teams.direct(team, userId)
  const previous = await teams.direct(team, target)
  if (!permits(role, manager?.role, action, previous?.role) || !(await repo.member(org, target)))
    throw Error('Denied')
  if (action === 'drop') teams.drop(team, target)
  else {
    if (action !== 'add' && !previous) throw Error('Not a member')
    if ((action === 'add' || action === 'promote') && !(await eligible(target)))
      throw Error('Inactive')
    if (action !== 'add' || !previous)
      teams.assign({ team, userId: target, role: action === 'promote' ? 'maintainer' : 'member' })
  }
  return { team }
}
