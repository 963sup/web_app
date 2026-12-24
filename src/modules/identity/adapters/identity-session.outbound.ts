import type { IdentitySessionPort } from '../ports/identity-session.ports'

type SessionSnapshot = Readonly<{
  userId: string
  issuedAtMs: number
  expiresAtMs: number
  revoked: boolean
}>

export function identitySessionPort(
  list: (userId: string) => Promise<Array<{ key: string; value: SessionSnapshot }>>,
  active: (snapshot: SessionSnapshot, nowMs: number) => boolean,
  operations: Omit<IdentitySessionPort, 'list'>,
): IdentitySessionPort {
  return {
    ...operations,
    async list(userId, nowMs) {
      return (await list(userId)).map((entry) => ({
        key: entry.key,
        issuedAtMs: entry.value.issuedAtMs,
        expiresAtMs: entry.value.expiresAtMs,
        active: active(entry.value, nowMs),
      }))
    },
  }
}
