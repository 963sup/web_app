import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { rateLimitStore } from '../../infrastructure/firebase/rate-limit.server'
import { withIdentityStores } from '../../modules/identity/infrastructure/identity-store.di'
import {
  exchangeIdentitySession,
  loadAuthorizedAccountView,
} from '../../modules/identity/application/identity-account.services'
import type { Action, VerifiedProof } from '../../modules/identity/ports/identity-exchange.ports'
import { checkRateLimit } from '../../platform/execution/rate-limit.server'
import type { RateLimitPolicy } from '../../platform/execution/rate-limit.contract'
import { digest } from '../../platform/session/session.server'
import { authorizeRequest } from '../../platform/authorization/gate.server'
import { resolvePrincipal } from '../../platform/session/principal.server'

import { sessionPort } from './session.server'

export async function enforceRateLimit(
  policy: RateLimitPolicy,
  subject: string,
  nowMs = Date.now(),
) {
  return firebaseTransaction((db, tx) =>
    checkRateLimit(rateLimitStore(db, tx), policy, subject, nowMs),
  )
}

export async function exchange(action: Action, input: VerifiedProof, previous: string | null) {
  return withIdentityStores((accounts, store) =>
    exchangeIdentitySession(accounts, sessionPort(store), action, input, previous, Date.now()),
  )
}

export async function current(token: string) {
  const key = await digest(token)
  return withIdentityStores(async (accounts, store) => {
    const session = await store.read(key)
    if (!session) return null
    return loadAuthorizedAccountView(accounts, (decide) =>
      authorizeRequest(crypto.randomUUID(), resolvePrincipal(session, Date.now()), decide),
    )
  })
}

export async function logout(token: string) {
  const key = await digest(token)
  await withIdentityStores((_, store) => {
    store.revoke(key)
    return Promise.resolve()
  })
}
