import { activeAffiliation, liveEnterpriseTeam } from '../../membership/policy'
import {
  DEFAULT_ENTERPRISE_POLICY,
  canManageOrganization,
  isEnterpriseOwner,
} from '../../authorization/policy'
import type { MembershipReader } from '../../membership/contracts'
import {
  addEnterpriseOwner,
  approve,
  isBasePermissionLevel,
  normalizeEnterprisePolicy,
  removableOwners,
  removeEnterpriseOwner,
  slug,
} from '../domain/enterprise-enterprise.aggregates'
import { affiliations, enterpriseDetails, requesterOwns } from './enterprise-scope.queries'
import type { GroupStore } from '../domain/enterprise-enterprise.repositories'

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
export async function myEnterprises(repo: GroupStore, access: MembershipReader, actor: string) {
  const result = new Set(await repo.owned(actor))
  for (const link of await affiliations(repo, access, actor))
    if (link?.active || link?.requester === actor) result.add(link.enterprise)
  return [...result]
}
export async function enterprise(
  repo: GroupStore,
  access: MembershipReader,
  actor: string,
  input: EnterpriseInput,
  eligible: (user: string) => Promise<boolean>,
  detachRepositories?: (org: string) => Promise<void>,
) {
  const { action, id = '', target = '' } = input
  if (action === 'mine') return myEnterprises(repo, access, actor)
  if (action === 'details')
    return (await enterpriseDetails(repo, access, actor, eligible, input.enterprise)).detail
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
  const changeAffiliation = async () => {
    if (!org) throw Error('Missing organization')
    const link = await repo.link(org)
    const owner = await canManageOrganization(access, org, actor)
    if (action === 'request') {
      if (!owner || link) throw Error('Denied')
      const membership = await access.membership(org, actor)
      if (!membership) throw Error('Denied')
      const request = {
        membership,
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
      repo.save(approve(link, id, admin, await requesterOwns(access, eligible, link)))
    } else {
      if (!admin && !owner) throw Error('Denied')
      if (link.active) {
        if (!detachRepositories) throw Error('Denied')
        const seats = await repo.seats(key, 'link', link.id)
        await detachRepositories(org)
        for (const seat of seats) repo.drop(key, seat.team, seat.user)
      }
      repo.detach(org)
    }
    return { org }
  }
  if (action === 'request' || action === 'approve' || action === 'detach')
    return changeAffiliation()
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
  const updateOwners = async () => {
    if (typeof target !== 'string' || !/^[-a-f0-9]{36}$/.test(target)) throw Error('Invalid target')
    if (action === 'addOwner') {
      if (!(await eligible(target))) throw Error('Denied')
      const next = addEnterpriseOwner(group.owners, target)
      repo.updateOwners(key, next)
      return { owners: next }
    }
    const next = removeEnterpriseOwner(group.owners, target)
    if (!(await removableOwners(group.owners, eligible)).has(target)) throw Error('Last owner')
    repo.updateOwners(key, next)
    return { owners: next }
  }
  if (action === 'addOwner' || action === 'removeOwner') return updateOwners()
  return repo.manageEnterpriseTeam(
    key,
    input.team ?? '',
    action,
    target,
    org,
    (seat) => liveEnterpriseTeam(repo, access, key, seat),
    async () => {
      const link = await repo.link(org)
      const membership = await access.membership(org, target)
      if (!link || !activeAffiliation(link, key) || !membership || !(await eligible(target)))
        throw Error('Denied')
      return { link: link.id, membership }
    },
  )
}
