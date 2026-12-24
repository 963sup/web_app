import { identitySessionPort } from '../../modules/identity/adapters/identity-session.outbound'
import type { IdentitySessionPort } from '../../modules/identity/ports/identity-session.ports'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { digest, issue, recentActor } from '../../platform/session/session.server'
import type { SessionStore } from '../../platform/session/store.port'

export function sessionPort(store: SessionStore): IdentitySessionPort {
  return identitySessionPort(
    (userId) => store.list(userId),
    (snapshot, nowMs) => Boolean(resolvePrincipal(snapshot, nowMs)),
    {
      issue: (userId, nowMs) => issue(store, userId, nowMs),
      revoke: (key) => store.revoke(key),
      recentActor: (key, nowMs) => recentActor(store, key, nowMs),
      digest,
    },
  )
}
