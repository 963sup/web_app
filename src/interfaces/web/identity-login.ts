import { createClientOnlyFn } from '@tanstack/react-start'
import { postIdentity } from '../web/workspace-api'

type LoginProvider = 'firebase' | 'line' | 'telegram'
export type IdentitySession = {
  userId: string
  handle?: string | null
  providers: Array<LoginProvider>
}

let cachedSession: IdentitySession | null | undefined
let pendingCurrent: Promise<IdentitySession | null> | null = null
let sessionEpoch = 0

export function clearIdentityCache() {
  sessionEpoch += 1
  cachedSession = undefined
  pendingCurrent = null
}

export function peekIdentitySession(): IdentitySession | null | undefined {
  return typeof window === 'undefined' ? undefined : cachedSession
}

export const loginProof = createClientOnlyFn(
  async (provider: LoginProvider, used?: ReadonlySet<string>) => {
    if (provider === 'firebase') return (await import('../web/login.client')).loginProof()
    if (provider === 'line') return (await import('../line/mini-app/login.client')).loginProof(used)
    return (await import('../telegram/mini-app/login.client')).loginProof(used)
  },
)

export function sendIdentity(
  action: string,
  provider?: LoginProvider,
  credential?: string,
): Promise<IdentitySession | null> {
  if (action === 'current' && typeof window !== 'undefined') {
    if (cachedSession !== undefined) return Promise.resolve(cachedSession)
    if (pendingCurrent) return pendingCurrent
    const epoch = sessionEpoch
    const request = postIdentity<IdentitySession | null>({ action: 'current' })
      .then((value) => {
        if (sessionEpoch === epoch) cachedSession = value
        return value
      })
      .finally(() => {
        if (pendingCurrent === request) pendingCurrent = null
      })
    pendingCurrent = request
    return request
  }
  clearIdentityCache()
  const epoch = sessionEpoch
  return postIdentity<IdentitySession | null>({ action, provider, credential }).then((value) => {
    if (action === 'logout' && sessionEpoch === epoch) cachedSession = null
    return value
  })
}
