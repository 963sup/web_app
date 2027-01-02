export function isUuidV4(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
  )
}
export function uuidV4(value: string) {
  if (!isUuidV4(value)) throw Error('Invalid UUID')
  return value
}
export function canonicalSlug(value: string) {
  if (typeof value !== 'string' || value.length > 39 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value))
    throw Error('Invalid slug')
  return value.toLowerCase()
}
export function invariant(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid persisted value')
}
export function timestamp(n: number) {
  invariant(Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000)
  return n
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Returns true when the value matches a canonical UUID string. */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}

export function parseUuid(value: unknown, label: string): string {
  if (typeof value !== 'string') throw Error('Invalid ' + label)
  return uuidV4(value)
}

export function parseTimestamp(value: unknown, label: string): number {
  if (typeof value !== 'number') throw Error('Invalid ' + label)
  return timestamp(value)
}

export function requiredInput(value: string) {
  if (!value.trim() || value.length > 2000) throw Error('Invalid input')
  return value
}
