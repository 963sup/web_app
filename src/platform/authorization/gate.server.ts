import type { Principal, RequestContext } from '../request/context.contract'

async function isAuthorized(
  request: RequestContext,
  decide: (principal: Principal) => boolean | Promise<boolean>,
): Promise<boolean> {
  if (!request.principal) return false
  return (await decide(request.principal)) === true
}

// The trusted caller resolves the verified session before invoking this gate.
export async function authorizeRequest(
  requestId: string,
  principal: Principal | null,
  decide: (principal: Principal) => boolean | Promise<boolean>,
): Promise<RequestContext | null> {
  if (!requestId.trim()) throw new Error('Missing request ID')
  const request = Object.freeze({
    requestId,
    principal: principal ? Object.freeze({ ...principal }) : null,
  })
  return (await isAuthorized(request, decide)) ? request : null
}
