export function login(value: string) {
  if (
    typeof value !== 'string' ||
    value.length > 39 ||
    !/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(value)
  )
    throw Error('Invalid login')
  return value.toLowerCase()
}
