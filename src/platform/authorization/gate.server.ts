import type { Principal, RequestContext } from '../request/context.contract'

export async function isAuthorized(
  request: RequestContext,
  decide: (principal: Principal) => boolean | Promise<boolean>,
): Promise<boolean> {
  if (!request.principal) return false
  return (await decide(request.principal)) === true
}
