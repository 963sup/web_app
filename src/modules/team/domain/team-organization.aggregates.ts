type Role = 'owner' | 'member'

export type Team = {
  team: string
  parent: string
  staffing?: { code: string; name: string; revision: number }
}
export type Assignment = { team: string; userId: string; role: 'member' | 'maintainer' }
type Access = Assignment['role'] | 'inherited'
export async function ancestry(
  parentOf: (id: string) => Promise<string | undefined>,
  team: string,
  parent: string,
) {
  const seen = new Set([team])
  const path: Array<string> = []
  let current = parent
  while (current) {
    if (seen.has(current)) throw Error('Cycle')
    const next = await parentOf(current)
    if (next === undefined) throw Error('Invalid parent')
    seen.add(current)
    path.push(current)
    current = next
  }
  return path
}
export async function effective(
  tree: ReadonlyMap<string, string>,
  direct: ReadonlyArray<Pick<Assignment, 'team' | 'role'>>,
) {
  const roles = new Map<string, Access>()
  for (const { team, role } of direct) {
    const parent = tree.get(team)
    if (parent === undefined) throw Error('Missing team')
    roles.set(team, role)
    for (const ancestor of await ancestry((id) => Promise.resolve(tree.get(id)), team, parent))
      if (!roles.has(ancestor)) roles.set(ancestor, 'inherited')
  }
  return roles
}
export function permits(
  actor: Role,
  role: Access | undefined,
  action: string,
  previous?: Assignment['role'],
) {
  return (
    actor === 'owner' ||
    (role === 'maintainer' && (action === 'add' || action === 'drop') && previous !== 'maintainer')
  )
}
