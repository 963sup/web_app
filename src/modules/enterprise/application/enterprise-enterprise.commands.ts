import {
  DEFAULT_ENTERPRISE_POLICY,
  addEnterpriseOwner,
  approve,
  isBasePermissionLevel,
  isEnterpriseOwner,
  normalizeEnterprisePolicy,
  removeEnterpriseOwner,
  slug,
  teamId,
} from '../domain/enterprise-enterprise.aggregates'
import { affiliations, hasActiveEnterpriseMembership, live } from './enterprise-scope.queries'
import type { GroupStore } from '../domain/enterprise-enterprise.repositories'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'

export type EnterpriseInput = {
  enterprise?: string
  action?: string
  name?: string
  org?: string
  team?: string
  target?: string
  id?: string
  allowInternalRepositories?: boolean
  allowOutsideCollaborators?: boolean
  maxBasePermission?: string
}
export async function enterprise(
  repo: GroupStore,
  access: OrganizationAccess,
  actor: string,
  input: EnterpriseInput,
  eligible: (user: string) => Promise<boolean>,
) {
  const { action, id = '', target = '' } = input
  if (action === 'mine') {
    const result = new Set(await repo.owned(actor))
    for (const link of await affiliations(repo, access, actor))
      if (link?.active || link?.requester === actor) result.add(link.enterprise)
    return [...result]
  }
  const key = slug(input.enterprise ?? '')
  const group = await repo.get(key)
  if (action === 'create') {
    const name = input.name?.trim()
    if (group || !name || name.length > 100) throw Error('Invalid enterprise')
    repo.create({ slug: key, name, owners: [actor], policy: DEFAULT_ENTERPRISE_POLICY })
    return { slug: key }
  }
  if (!group) throw Error('Denied')
  const admin = isEnterpriseOwner(group, actor)
  const org = input.org ? access.scope(input.org) : ''
  if (action === 'details') {
    const links = await repo.links(key)
    const mine = admin ? [] : await access.organizations(actor)
    const member = admin || hasActiveEnterpriseMembership(links, mine)
    const visible = []
    for (const l of links) {
      const owner = admin || (mine.includes(l.org) && (await access.role(l.org, actor)) === 'owner')
      if (owner || (member && l.active))
        visible.push({ org: l.org, active: l.active, id: owner ? l.id : null })
    }
    if (!admin && !visible.length) throw Error('Denied')
    return {
      name: group.name,
      admin,
      links: visible,
      teams: member ? await repo.teams(key) : [],
      owners: admin ? group.owners : [],
      policy: normalizeEnterprisePolicy(group.policy),
    }
  }
  if (action === 'request' || action === 'approve' || action === 'detach') {
    if (!org) throw Error('Missing organization')
    const link = await repo.link(org)
    const owner = (await access.role(org, actor)) === 'owner'
    if (action === 'request') {
      if (!owner || link) throw Error('Denied')
      const request = {
        org,
        enterprise: key,
        id: crypto.randomUUID(),
        requester: actor,
        active: false,
      }
      repo.save(request)
      return { id: request.id }
    }
    if (!link || link.enterprise !== key || link.id !== id) throw Error('Denied')
    if (action === 'approve') {
      repo.save(
        approve(
          link,
          id,
          admin,
          (await access.role(org, link.requester)) === 'owner' && (await eligible(link.requester)),
        ),
      )
    } else {
      if (!admin && !owner) throw Error('Denied')
      repo.detach(org)
    }
    return { org }
  }
  if (!admin) throw Error('Denied')
  if (action === 'policy') {
    const current = normalizeEnterprisePolicy(group.policy)
    if (input.maxBasePermission !== undefined && !isBasePermissionLevel(input.maxBasePermission)) {
      throw Error('Invalid policy')
    }
    const nextPolicy = normalizeEnterprisePolicy({
      allowInternalRepositories:
        typeof input.allowInternalRepositories === 'boolean'
          ? input.allowInternalRepositories
          : current.allowInternalRepositories,
      allowOutsideCollaborators:
        typeof input.allowOutsideCollaborators === 'boolean'
          ? input.allowOutsideCollaborators
          : current.allowOutsideCollaborators,
      maxBasePermission: input.maxBasePermission ?? current.maxBasePermission,
    })
    repo.updatePolicy(key, nextPolicy)
    return { policy: nextPolicy }
  }
  if (action === 'addOwner' || action === 'removeOwner') {
    if (typeof target !== 'string' || !/^[-a-f0-9]{36}$/.test(target)) throw Error('Invalid target')
    if (action === 'addOwner') {
      if (!(await eligible(target))) throw Error('Denied')
      const next = addEnterpriseOwner(group.owners, target)
      repo.updateOwners(key, next)
      return { owners: next }
    }
    const next = removeEnterpriseOwner(group.owners, target)
    let hasActiveOwner = false
    for (const owner of next) {
      if (await eligible(owner)) {
        hasActiveOwner = true
        break
      }
    }
    if (!hasActiveOwner) throw Error('Last owner')
    repo.updateOwners(key, next)
    return { owners: next }
  }
  const team = teamId(input.team ?? '')
  const exists = await repo.team(key, team)
  if (action === 'createTeam' && !exists) {
    repo.createTeam(key, team)
    return { team }
  }
  if (!exists) throw Error('Unknown team')
  if (action === 'roster') {
    const roster = []
    for (const seat of await repo.seats(key, 'team', team))
      if (await live(repo, access, key, seat)) roster.push({ user: seat.user, org: seat.org })
    return roster
  }
  if (typeof target !== 'string' || !/^[-a-f0-9]{36}$/.test(target)) throw Error('Invalid target')
  if (action === 'drop') repo.drop(key, team, target)
  else if (action === 'add' && org) {
    const link = await repo.link(org)
    const membership = await access.membership(org, target)
    if (!link?.active || link.enterprise !== key || !membership || !(await eligible(target)))
      throw Error('Denied')
    repo.assign(key, { org, team, user: target, link: link.id, membership })
  } else throw Error('Unknown operation')
  return { team }
}
