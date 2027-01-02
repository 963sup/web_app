import { isLevel, isOwner } from '../../authorization/policy'
import type { ReserveOrganizationHandle } from '../../identity/contracts'
import type { Organization } from '../domain/organization-organization.aggregates'
import { uuidV4 } from '../../../shared/primitives/values'
import type { TeamInput } from '../../team/contracts'
import { directory } from './organization-directory.queries'
import {
  create,
  restrictions,
  setBasePermission,
} from '../domain/organization-organization.aggregates'
import { login, teamSlug } from '../domain/organization-login.value-objects'
import { organizationUsers, otherActiveOwner, transition } from '../../membership/policy'
import { respond } from '../domain/organization-invitation.aggregates'
import type { Registry } from '../domain/organization-organization.repositories'

export type Input = TeamInput & {
  op: string
  org?: string
  name?: string
  target?: string
  id?: string
  cursor?: string
  revision?: number
  limits?: Array<string>
  previous?: string
  level?: string
  confirmed?: boolean
  readIssues?: boolean
}
export async function createOrganization(
  repo: Registry,
  reserve: ReserveOrganizationHandle,
  actor: string,
  input: Pick<Input, 'org' | 'name'>,
) {
  const org = login(input.org ?? '')
  if (await repo.load(org)) throw Error('Already exists')
  const organization = create(org, input.name)
  await reserve(org)
  repo.save(organization)
  repo.join({ org, userId: actor, revision: crypto.randomUUID(), role: 'owner' })
  return { org }
}

export async function govern(
  repo: Registry,
  actor: string,
  input: Input,
  eligible: (id: string) => Promise<boolean>,
  hooks?: {
    discussionSource?: (org: string, name: string) => Promise<string>
    guard: (org: string, user: string, team?: string) => Promise<void>
    prepareCleanup?: (org: string, kind: 'user' | 'team', target: string) => Promise<() => void>
  },
) {
  const { op, target = '', id = '', cursor = '' } = input
  if (op === 'mine' || op === 'inbox' || op === 'members' || op === 'sent')
    return directory(repo, actor, op, input.org ?? '', cursor, eligible)
  const org = login(input.org ?? '')
  const record = await repo.load(org)
  if (!record) throw Error('Denied')
  const self = await repo.member(org, actor)
  const reply = async (response: 'accept' | 'decline') => {
    const invite = await repo.invitation(org, actor)
    if (!invite || invite.id !== id) throw Error('Denied')
    if (response === 'accept' && invite.status === 'accepted' && self) return { org }
    const status = respond(invite, actor, Date.now(), response)
    if (self) throw Error('Already joined')
    if (status === 'accepted')
      repo.join({ org, userId: actor, revision: crypto.randomUUID(), role: 'member' })
    repo.send({ ...invite, status })
    return { org }
  }
  if (op === 'accept' || op === 'decline') return reply(op)
  if (!self) throw Error('Denied')
  const departure = async (kind: 'team' | 'user', subject: string, owners = record.owners) => {
    if (!hooks?.prepareCleanup) throw Error('Denied')
    if (kind === 'user') await hooks.guard(org, subject)
    const cleanup = await hooks.prepareCleanup(org, kind, subject)
    return () => {
      cleanup()
      repo.save({
        ...record,
        owners,
        governanceRevision: (record.governanceRevision ?? 0) + 1,
        allocations: (record.allocations ?? []).filter(
          (a) => a.kind !== kind || a.target !== subject,
        ),
      })
    }
  }
  if (op === 'team' && input.action !== 'delete')
    return repo.manageTeam(repo, self, input, eligible, hooks?.guard)
  if (!isOwner(self.role)) throw Error('Denied')
  if (op === 'team') {
    const cleanup = await departure('team', teamSlug(input.team ?? ''))
    const result = await repo.manageTeam(repo, self, input, eligible)
    cleanup()
    return result
  }
  if (op === 'discussionSource') {
    const discussionSource = hooks?.discussionSource
    if (typeof input.target !== 'string' || !discussionSource)
      throw Error('Invalid discussion source')
    const next = { ...record }
    if (target === '') delete next.discussionRepositoryId
    else next.discussionRepositoryId = uuidV4(await discussionSource(org, target))
    repo.save(next)
    return { org }
  }
  if (op === 'roleSettings') return roleSettings(repo, org, record, eligible)
  if (op === 'basePermission' || op === 'roleAssignment')
    return changeAccess(repo, org, record, input, eligible)
  uuidV4(target)
  const member = await repo.member(org, target)
  const invitation = async () => {
    const prior = await repo.invitation(org, target)
    if (op === 'revoke') {
      if (!prior || prior.id !== id || prior.status !== 'pending') throw Error('Denied')
      repo.send({ ...prior, status: 'revoked' })
      return { org }
    }
    if (member || !(await eligible(target))) throw Error('Denied')
    if (prior?.status === 'pending' && prior.expires > Date.now()) return { id: prior.id }
    const next = crypto.randomUUID()
    repo.send({ org, target, id: next, status: 'pending', expires: Date.now() + 604800000 })
    return { id: next }
  }
  if (op === 'invite' || op === 'revoke') return invitation()
  const changeMembership = async () => {
    if (!member || (op !== 'owner' && op !== 'member' && op !== 'remove')) throw Error('Denied')
    if (op === 'owner' && !(await eligible(target))) throw Error('Denied')
    const owners = transition(self.role, member.role, op, record.owners)
    if (isOwner(member.role) && (op === 'member' || op === 'remove')) {
      const hasOtherActiveOwner = await otherActiveOwner(repo, org, target, eligible)
      if (!hasOtherActiveOwner) throw Error('Last owner')
    }
    if (op === 'remove') {
      const cleanup = await departure('user', target, owners)
      const teams = repo.teams(org)
      for (const entry of await teams.assignments(target)) teams.drop(entry.team, target)
      repo.remove(org, target)
      cleanup()
    } else {
      if (owners !== record.owners) repo.save({ ...record, owners })
      repo.join({ ...member, role: op })
    }
    return { org }
  }
  return changeMembership()
}

async function roleSettings(
  repo: Registry,
  org: string,
  record: Organization,
  eligible: (id: string) => Promise<boolean>,
) {
  const revision = record.governanceRevision ?? 0,
    grants = record.allocations ?? []
  const members: Array<string> = []
  for (const user of await organizationUsers(repo, org))
    if (await eligible(user)) members.push(user)
  return {
    revision,
    grants,
    base: record.basePermission ?? 'none',
    limits: record.limits ?? [],
    readIssues: record.readIssues === true,
    members,
    teams: (await repo.teams(org).all()).map((t) => t.team),
  }
}

async function changeAccess(
  repo: Registry,
  org: string,
  record: Organization,
  input: Input,
  eligible: (id: string) => Promise<boolean>,
) {
  const { op, target = '' } = input
  const revision = record.governanceRevision ?? 0,
    grants = record.allocations ?? []
  if (input.revision !== revision || input.confirmed !== true) throw Error('Stale or unconfirmed')
  if (op === 'basePermission') {
    const limits = input.limits
    if (
      !Array.isArray(limits) ||
      limits.some((x) => !restrictions.includes(x)) ||
      limits.length !== new Set(limits).size ||
      typeof input.readIssues !== 'boolean'
    )
      throw Error('Invalid controls')
    repo.save({
      ...setBasePermission(record, target),
      limits,
      readIssues: input.readIssues,
      governanceRevision: revision + 1,
    })
    return {
      org,
      basePermission: target,
      previous: [record.basePermission, ...(record.limits ?? []), record.readIssues].join(','),
      next: [target, ...limits, input.readIssues].join(','),
    }
  }
  const kind = input.action
  if (kind !== 'user' && kind !== 'team') throw Error('Invalid subject')
  const previous = input.previous ?? '',
    level = input.level ?? ''
  if (
    typeof previous !== 'string' ||
    typeof level !== 'string' ||
    (!previous && !level) ||
    (previous && !isLevel(previous)) ||
    (level && !isLevel(level))
  )
    throw Error('Invalid role')
  const member = kind === 'user' ? await repo.member(org, uuidV4(target)) : undefined
  if (
    kind === 'user'
      ? !member || (level && !(await eligible(target)))
      : !target || teamSlug(target) !== target || !(await repo.teams(org).find(target))
  )
    throw Error('Invalid target')
  const matches = (a: (typeof grants)[number], role: string) =>
    a.kind === kind && a.target === target && a.role === role
  if (previous && !grants.some((a) => matches(a, previous))) throw Error('Missing role')
  const allocations = grants.filter((a) => !matches(a, previous))
  if (isLevel(level) && !allocations.some((a) => matches(a, level)))
    allocations.push({
      kind,
      target,
      role: level,
      membership: member?.revision ?? '',
    })
  repo.save({ ...record, allocations, governanceRevision: revision + 1 })
  return { org, subject: kind + '-' + target, previous, next: level }
}
