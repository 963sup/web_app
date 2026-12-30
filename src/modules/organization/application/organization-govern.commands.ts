import { uuidV4 } from '../../../shared/primitives/values'
import { manageTeam } from './organization-team.commands'
import type { TeamInput } from './organization-team.commands'
import { directory } from './organization-directory.queries'
import { create, setBasePermission } from '../domain/organization-organization.aggregates'
import { login } from '../domain/organization-login.value-objects'
import { transition } from '../domain/organization-membership.aggregates'
import { respond } from '../domain/organization-invitation.aggregates'
import type { Registry } from '../domain/organization-organization.repositories'

export type Input = TeamInput & {
  op: string
  org?: string
  name?: string
  target?: string
  id?: string
  cursor?: string
}
export async function govern(
  repo: Registry,
  actor: string,
  input: Input,
  eligible: (id: string) => Promise<boolean>,
  discussionSource?: (org: string, name: string) => Promise<string>,
) {
  const { op, target = '', id = '', cursor = '' } = input
  if (op === 'mine' || op === 'inbox' || op === 'members' || op === 'sent')
    return directory(repo, actor, op, input.org ?? '', cursor)
  const org = login(input.org ?? '')
  const record = await repo.load(org)
  if (op === 'create') {
    if (record || (await repo.handleTaken(org))) throw Error('Already exists')
    repo.claimHandle(org)
    repo.save(create(org, input.name))
    repo.join({ org, userId: actor, revision: crypto.randomUUID(), role: 'owner' })
    return { org }
  }
  if (!record) throw Error('Denied')
  const self = await repo.member(org, actor)
  if (op === 'accept' || op === 'decline') {
    const invite = await repo.invitation(org, actor)
    if (!invite || invite.id !== id) throw Error('Denied')
    if (op === 'accept' && invite.status === 'accepted' && self) return { org }
    const status = respond(invite, actor, Date.now(), op)
    if (self) throw Error('Already joined')
    if (status === 'accepted')
      repo.join({ org, userId: actor, revision: crypto.randomUUID(), role: 'member' })
    repo.send({ ...invite, status })
    return { org }
  }
  if (!self) throw Error('Denied')
  if (op === 'team') return manageTeam(repo, self, input, eligible)
  if (self.role !== 'owner') throw Error('Denied')
  if (op === 'discussionSource') {
    if (typeof input.target !== 'string' || !discussionSource)
      throw Error('Invalid discussion source')
    const next = { ...record }
    if (target === '') delete next.discussionRepositoryId
    else next.discussionRepositoryId = uuidV4(await discussionSource(org, target))
    repo.save(next)
    return { org }
  }
  if (op === 'basePermission') {
    repo.save(setBasePermission(record, target))
    return { org, basePermission: target }
  }
  uuidV4(target)
  const member = await repo.member(org, target)
  if (op === 'invite' || op === 'revoke') {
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
  if (!member || (op !== 'owner' && op !== 'member' && op !== 'remove')) throw Error('Denied')
  if (op === 'owner' && !(await eligible(target))) throw Error('Denied')
  const owners = transition(self.role, member.role, op, record.owners)
  if (member.role === 'owner' && (op === 'member' || op === 'remove')) {
    let hasOtherActiveOwner = false
    let memberCursor = ''
    for (;;) {
      const page = await repo.list('org', org, memberCursor)
      for (const entry of page) {
        if (entry.userId !== target && entry.role === 'owner' && (await eligible(entry.userId))) {
          hasOtherActiveOwner = true
          break
        }
      }
      if (hasOtherActiveOwner || page.length < 25) break
      memberCursor = org + '_' + page[24].userId
    }
    if (!hasOtherActiveOwner) throw Error('Last owner')
  }
  if (op === 'remove') {
    const teams = repo.teams(org)
    for (const entry of await teams.assignments(target)) teams.drop(entry.team, target)
  }
  if (owners !== record.owners) repo.save({ ...record, owners })
  if (op === 'remove') repo.remove(org, target)
  else repo.join({ ...member, role: op })
  return { org }
}
