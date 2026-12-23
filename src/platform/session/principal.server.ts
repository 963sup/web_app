import type { Principal } from '../request/context.contract'

// Supplied by the server after verification and identity binding, never parsed from a request body.
export type VerifiedSession = Readonly<{
  userId: string
  issuedAtMs: number
  expiresAtMs: number
  revoked: boolean
}>

export function resolvePrincipal(session: VerifiedSession | null, nowMs: number): Principal | null {
  if (
    !session ||
    session.revoked !== false ||
    typeof session.userId !== 'string' ||
    !session.userId.trim() ||
    session.userId.trim() !== session.userId ||
    !Number.isSafeInteger(nowMs) ||
    !Number.isSafeInteger(session.issuedAtMs) ||
    !Number.isSafeInteger(session.expiresAtMs) ||
    session.issuedAtMs < 0 ||
    nowMs < session.issuedAtMs ||
    nowMs >= session.expiresAtMs
  )
    return null
  return Object.freeze({ userId: session.userId })
}
