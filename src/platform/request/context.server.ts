import type { Principal, RequestContext } from './context.contract'

// The trusted caller resolves the verified session before invoking this gate.
export async function createRequestContext(
  requestId: string,
  principal: Principal | null,
  decide: (principal: Principal) => boolean | Promise<boolean>,
): Promise<RequestContext | null> {
  if (!requestId.trim()) throw new Error('Missing request ID')
  const request = Object.freeze({
    requestId,
    principal: principal ? Object.freeze({ ...principal }) : null,
  })
  return request.principal && (await decide(request.principal)) === true ? request : null
}
