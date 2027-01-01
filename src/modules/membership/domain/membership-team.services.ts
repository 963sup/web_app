type DirectRole = 'member' | 'maintainer'
type Access = DirectRole | 'inherited'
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
  parentOf: (id: string) => Promise<string | undefined>,
  direct: ReadonlyArray<{ team: string; role: DirectRole }>,
) {
  const roles = new Map<string, Access>()
  for (const { team, role } of direct) {
    const parent = await parentOf(team)
    if (parent === undefined) throw Error('Missing team')
    roles.set(team, role)
    for (const ancestor of await ancestry(parentOf, team, parent))
      if (!roles.has(ancestor)) roles.set(ancestor, 'inherited')
  }
  return roles
}

export function validSeat(
  seat: { link: string; membership: string },
  link: string,
  membership: string | null,
) {
  return seat.link === link && seat.membership === membership
}

export function hasActiveEnterpriseMembership(
  links: ReadonlyArray<{ active: boolean; org: string }>,
  organizations: ReadonlyArray<string>,
) {
  return links.some((link) => link.active && organizations.includes(link.org))
}

export function activeAffiliation(
  link: { active: boolean; enterprise: string } | undefined,
  enterprise: string,
) {
  return !!link?.active && link.enterprise === enterprise
}

export async function liveEnterpriseTeam(
  repo: {
    link: (org: string) => Promise<{ id: string; active: boolean; enterprise: string } | undefined>
  },
  access: { membership: (org: string, user: string) => Promise<string | null> },
  group: string,
  seat: { org: string; user: string; membership: string; link: string },
) {
  const source = await repo.link(seat.org)
  return Boolean(
    source &&
    activeAffiliation(source, group) &&
    validSeat(seat, source.id, await access.membership(seat.org, seat.user)),
  )
}
