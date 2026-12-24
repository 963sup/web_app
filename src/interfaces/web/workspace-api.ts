export async function callWorkspace<T>(
  operation: Record<string, unknown>,
  action: 'workspace' | 'workforce' | 'salaryBand' = 'workspace',
): Promise<T> {
  return postIdentity<T>({ action, operation })
}

export async function postIdentity<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/identity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error('Denied')
  return response.json() as Promise<T>
}
