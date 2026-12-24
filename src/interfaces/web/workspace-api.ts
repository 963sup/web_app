export async function callWorkspace<T>(operation: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/identity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'workspace', operation }),
  })
  if (!response.ok) throw Error('Denied')
  return response.json() as Promise<T>
}
