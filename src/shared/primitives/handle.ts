import { canonicalSlug } from './values'

export type Handle = string & { readonly handle: unique symbol }

const reserved = new Set([
  'admin',
  'api',
  'auth',
  'enterprises',
  'explore',
  'issues',
  'login',
  'logout',
  'me',
  'new',
  'notifications',
  'orgs',
  'projects',
  'search',
  'settings',
  'teams',
  'users',
])

export function handle(value: string): Handle {
  const normalized = canonicalSlug(value.startsWith('@') ? value.slice(1) : value)
  if (reserved.has(normalized)) throw Error('Reserved handle')
  return normalized as Handle
}

export function isReservedHandle(value: string) {
  return reserved.has(value.toLowerCase())
}
