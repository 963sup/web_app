import type { WorkspaceRequest, WorkspaceResult } from './workspace-contract'

export function callWorkspace<const TRequest extends WorkspaceRequest>(
  operation: TRequest,
): Promise<WorkspaceResult<TRequest>> {
  return send({ action: 'workspace', operation })
}

type IdentityRequest =
  | { action: 'manage' | 'workforce'; operation: object }
  | { action: string; provider?: string; credential?: string; operation?: never }
export function postIdentity<T>(body: IdentityRequest): Promise<T> {
  return send(body)
}
async function send<T>(
  body: IdentityRequest | { action: 'workspace'; operation: WorkspaceRequest },
): Promise<T> {
  const response = await fetch('/api/identity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error('Denied')
  return response.json() as Promise<T>
}
