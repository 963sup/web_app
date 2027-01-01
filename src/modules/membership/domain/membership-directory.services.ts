import type { Membership } from './membership-organization.aggregates'

type Registry = {
  list: (field: 'org' | 'userId', value: string, cursor: string) => Promise<Array<Membership>>
}
export async function* membershipPages(repo: Registry, field: 'userId' | 'org', value: string) {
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

export async function memberships(repo: Registry, user: string) {
  const result = []
  for await (const page of membershipPages(repo, 'userId', user))
    for (const { org, role } of page) result.push({ org, role })
  return result
}

export async function organizationUsers(repo: Registry, org: string) {
  const users: Array<string> = []
  for await (const page of membershipPages(repo, 'org', org))
    users.push(...page.map((m) => m.userId))
  return users
}
export async function assertOrganizationOwnerCoverage(
  organizations: Registry,
  userId: string,
  eligible: (id: string) => Promise<boolean>,
) {
  for (const { org, role } of await memberships(organizations, userId)) {
    if (role === 'owner' && !(await otherActiveOwner(organizations, org, userId, eligible)))
      throw Error('Last active owner')
  }
}
export async function otherActiveOwner(
  repo: Registry,
  org: string,
  target: string,
  eligible: (id: string) => Promise<boolean>,
) {
  for await (const page of membershipPages(repo, 'org', org))
    for (const entry of page)
      if (entry.userId !== target && entry.role === 'owner' && (await eligible(entry.userId)))
        return true
  return false
}
