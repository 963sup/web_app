export function uuid(id: string) {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
    throw Error('Invalid identifier')
  return id
}
export function label(value?: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) throw Error('Invalid name')
  return value.trim()
}
export function key(value: string) {
  if (typeof value !== 'string' || !/^[-a-zA-Z0-9_]{1,100}$/.test(value)) throw Error('Identifier')
  return value
}
