import { checkedWorkforce, parseGovernance } from './workspace-contract'
import type { WorkforceTransport, WorkspaceRequest, WorkspaceResult } from './workspace-contract'

export function callWorkspace<const TRequest extends WorkspaceRequest>(
  operation: TRequest,
): Promise<WorkspaceResult<TRequest>> {
  return send({ action: 'workspace', operation })
}

type IdentityRequest =
  | { action: 'manage'; operation: object }
  | { action: string; provider?: string; credential?: string; operation?: never }
export function postIdentity<T>(body: Extract<IdentityRequest, { operation?: never }>): Promise<T>
export function postIdentity(body: Extract<IdentityRequest, { action: 'manage' }>): Promise<unknown>
export function postIdentity(body: IdentityRequest): Promise<unknown> {
  if (body.action === 'manage') parseGovernance(body.operation)
  return send(body)
}
export const sendWorkforce: WorkforceTransport = (command) =>
  checkedWorkforce(command, (operation) => send({ action: 'workforce', operation }))
async function send<T>(
  body:
    | IdentityRequest
    | { action: 'workforce'; operation: object }
    | { action: 'workspace'; operation: WorkspaceRequest },
): Promise<T> {
  const response = await fetch('/api/identity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error('Denied', { cause: response.status })
  return response.json() as Promise<T>
}
export const loadApprovalQueue = () => callWorkspace({ op: 'approvalQueue' })
