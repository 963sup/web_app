export function repositoryName(value: string) {
  if (
    typeof value !== 'string' ||
    !/^[-a-zA-Z0-9_.]{1,100}$/.test(value) ||
    value === '.' ||
    value === '..'
  )
    throw Error('Invalid name')
  return value.toLowerCase() as string & { readonly repositoryName: unique symbol }
}
