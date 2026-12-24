export async function callWorkspace<T>(
  operation: Record<string, string | number | undefined>,
): Promise<T> {
  const response = await fetch('/api/identity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'workspace', operation }),
  })
  if (!response.ok) throw Error('Denied')
  return response.json() as Promise<T>
}

export function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}
