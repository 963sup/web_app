import { isAuthorized } from '../../../platform/authorization/gate.server'
import { resolvePrincipal } from '../../../platform/session/principal.server'
import type { Principal, RequestContext } from '../../../platform/request/context.contract'
import type { VerifiedSession } from '../../../platform/session/principal.server'

// Internal server entry. The caller supplies authoritative time and a verified snapshot.
export async function authorizeRequest(
  requestId: string,
  session: VerifiedSession | null,
  nowMs: number,
  decide: (principal: Principal) => boolean | Promise<boolean>,
): Promise<RequestContext | null> {
  if (!requestId.trim()) throw new Error('Missing request ID')
  const request = Object.freeze({ requestId, principal: resolvePrincipal(session, nowMs) })
  return (await isAuthorized(request, decide)) ? request : null
}
