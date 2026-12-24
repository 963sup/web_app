import type { Identity } from './identity-external-identity.value-objects'

export function binding(identity: Identity, boundAt: number) {
  if (!Number.isSafeInteger(boundAt) || boundAt < 0) throw Error('Invalid binding time')
  return Object.freeze({ identity, boundAt })
}
