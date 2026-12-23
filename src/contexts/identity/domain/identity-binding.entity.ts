import type { Identity } from './external-identity.vo'

export function binding(identity: Identity, boundAt: number) {
  if (!Number.isSafeInteger(boundAt) || boundAt < 0) throw Error('Invalid binding time')
  return Object.freeze({ identity, boundAt })
}
