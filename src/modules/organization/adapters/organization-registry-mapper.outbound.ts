import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import { login, teamSlug } from '../domain/organization-login.value-objects'
import {
  create,
  isBaseRepositoryPermission,
  restrictions,
  validRole,
} from '../domain/organization-organization.aggregates'
import type { Membership } from '../domain/organization-membership.aggregates'
import type { Invitation } from '../domain/organization-invitation.aggregates'
import type { Assignment } from '../domain/organization-team.aggregates'

type Row = Record<string, unknown>
export function organization(id: string, r: Row) {
  invariant(
    (r.discussionRepositoryId === undefined || typeof r.discussionRepositoryId === 'string') &&
      r.org === id,
  )
  const org = login(id)
  invariant(
    org === id &&
      typeof r.name === 'string' &&
      typeof r.owners === 'number' &&
      Number.isSafeInteger(r.owners) &&
      r.owners > 0 &&
      (r.basePermission === undefined || isBaseRepositoryPermission(r.basePermission)),
  )
  return {
    ...create(org, r.name),
    ...restoreGovernance(r),
    owners: r.owners,
    ...(r.discussionRepositoryId === undefined
      ? {}
      : { discussionRepositoryId: uuidV4(r.discussionRepositoryId) }),
    basePermission: isBaseRepositoryPermission(r.basePermission) ? r.basePermission : 'none',
  }
}
function scope(id: string, org: unknown, user: unknown) {
  invariant(typeof org === 'string')
  const normalizedOrg = login(org)
  invariant(normalizedOrg === org && typeof user === 'string' && id === org + '_' + uuidV4(user))
  return { org: normalizedOrg, userId: user }
}
export function membership(id: string, r: Row): Membership {
  const { role, revision } = r
  invariant(
    (role === 'owner' || role === 'member') &&
      (revision === undefined || typeof revision === 'string'),
  )
  return {
    ...scope(id, r.org, r.userId),
    role,
    ...(revision === undefined ? {} : { revision: uuidV4(revision) }),
  }
}
export function invitation(id: string, r: Row): Invitation {
  const { org, userId } = scope(id, r.org, r.target)
  const { status, expires } = r
  invariant(
    typeof expires === 'number' &&
      typeof r.id === 'string' &&
      (status === 'pending' ||
        status === 'accepted' ||
        status === 'declined' ||
        status === 'revoked'),
  )
  return { org, target: userId, status, expires: timestamp(expires), id: uuidV4(r.id) }
}
export function team(id: string, r: Row) {
  const slug = teamSlug(id)
  invariant(
    slug === id &&
      id === r.team &&
      typeof r.parent === 'string' &&
      r.parent !== id &&
      (!r.parent || teamSlug(r.parent) === r.parent),
  )
  return { team: slug, parent: r.parent }
}
export function assignment(id: string, r: Row): Assignment {
  invariant(
    typeof r.team === 'string' &&
      teamSlug(r.team) === r.team &&
      typeof r.userId === 'string' &&
      id === r.team + '_' + uuidV4(r.userId) &&
      (r.role === 'maintainer' || r.role === 'member'),
  )
  return { team: r.team, userId: r.userId, role: r.role }
}

function restoreGovernance(row: Row) {
  const { allocations = [], limits = [], governanceRevision = 0, readIssues = false } = row
  invariant(
    Array.isArray(allocations) &&
      Array.isArray(limits) &&
      limits.every((v) => restrictions.includes(v)) &&
      typeof readIssues === 'boolean' &&
      typeof governanceRevision === 'number' &&
      Number.isSafeInteger(governanceRevision) &&
      governanceRevision >= 0,
  )
  const values = allocations.map((raw: unknown) => {
    invariant(!!raw && typeof raw === 'object')
    const { kind, target, role, membership: stamp } = raw as Row
    invariant(
      (kind === 'team' || kind === 'user') &&
        typeof target === 'string' &&
        typeof stamp === 'string' &&
        validRole(role),
    )
    invariant(
      kind === 'team'
        ? teamSlug(target) === target && stamp === ''
        : uuidV4(target) === target && (stamp === 'original' || uuidV4(stamp) === stamp),
    )
    return { kind, target, role, membership: stamp } as const
  })
  return { allocations: values, limits: limits as Array<string>, governanceRevision, readIssues }
}
