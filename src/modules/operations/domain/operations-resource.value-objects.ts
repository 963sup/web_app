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

export function workerId(value: string) {
  return uuid(value) as string & { readonly worker: unique symbol }
}
export function engagementId(value: string) {
  return uuid(value) as string & { readonly engagement: unique symbol }
}
export function assignmentId(value: string) {
  return uuid(value) as string & { readonly assignment: unique symbol }
}
export function allocationId(value: string) {
  return uuid(value) as string & { readonly allocation: unique symbol }
}
export function budgetId(value: string) {
  return uuid(value) as string & { readonly budget: unique symbol }
}
export function documentId(value: string) {
  return uuid(value) as string & { readonly document: unique symbol }
}
export function licenseId(value: string) {
  return uuid(value) as string & { readonly license: unique symbol }
}
export function bookingId(value: string) {
  return uuid(value) as ReturnType<typeof assignmentId> | ReturnType<typeof allocationId>
}
