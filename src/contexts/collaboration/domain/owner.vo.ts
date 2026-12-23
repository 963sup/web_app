export function account(value: string) {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
  )
    throw Error('Invalid account')
  return value
}
export function repositoryOwner(kind: string | undefined, scope: string) {
  if (kind === 'personal') account(scope)
  else if (kind !== 'organization' || !scope || scope.includes(':') || scope.includes('/'))
    throw Error('Invalid owner')
  return Object.freeze({ kind, scope, key: kind + ':' + scope })
}
