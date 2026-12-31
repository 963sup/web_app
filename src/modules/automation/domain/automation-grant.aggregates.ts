import { uuidV4 } from '../../../shared/primitives/values'

/** Lifecycle state of an independent background execution authorization grant. */
export type GrantStatus = 'active' | 'revoked'

/**
 * Independent authorization delegation allowing background Actions runs to write
 * on behalf of a repository authority for one exact immutable workflow revision.
 *
 * Disabling a workflow leaves its grant active. Revoking or publishing a new
 * revision transitions the prior grant to `revoked`; re-approval always creates
 * a brand-new grant id so in-flight runs cannot inherit replacement authority.
 */
export type Grant = {
  id: string
  workflowId: string
  revision: number
  scope: string
  grantedBy: string
  permissions: { issues: 'write' }
  status: GrantStatus
  createdAt: number
  revokedAt: number | null
  revokedBy: string | null
}

/** Validates all persisted invariants on a {@link Grant} aggregate. */
export function checkGrant(value: unknown): Grant {
  if (typeof value !== 'object' || value === null) throw Error('Invalid grant')
  const grant = value as Record<string, unknown>
  if (
    typeof grant.id !== 'string' ||
    typeof grant.workflowId !== 'string' ||
    typeof grant.grantedBy !== 'string' ||
    typeof grant.revision !== 'number' ||
    !Number.isSafeInteger(grant.revision) ||
    grant.revision < 1 ||
    typeof grant.scope !== 'string' ||
    !grant.scope ||
    typeof grant.permissions !== 'object' ||
    grant.permissions === null ||
    (grant.permissions as Record<string, unknown>).issues !== 'write' ||
    typeof grant.createdAt !== 'number' ||
    !Number.isSafeInteger(grant.createdAt)
  )
    throw Error('Invalid grant')
  uuidV4(grant.id)
  uuidV4(grant.workflowId)
  uuidV4(grant.grantedBy)
  if (grant.status === 'active') {
    if (grant.revokedAt !== null || grant.revokedBy !== null) throw Error('Invalid active grant')
  } else if (grant.status === 'revoked') {
    if (
      typeof grant.revokedAt !== 'number' ||
      !Number.isSafeInteger(grant.revokedAt) ||
      typeof grant.revokedBy !== 'string'
    )
      throw Error('Invalid revoked grant')
    uuidV4(grant.revokedBy)
  } else {
    throw Error('Invalid grant status')
  }
  return value as Grant
}
