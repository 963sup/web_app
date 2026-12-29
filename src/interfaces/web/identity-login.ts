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

export function clearIdentityCache() {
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
    if (pendingCurrent) return pendingCurrent
    pendingCurrent = postIdentity<IdentitySession | null>({ action: 'current' })
      .then((value) => {
        cachedSession = value
        return value
      })
      .finally(() => {
        pendingCurrent = null
      })
    return pendingCurrent
  }
  clearIdentityCache()
  return postIdentity<IdentitySession | null>({ action, provider, credential }).then((value) => {
    if (action === 'logout') cachedSession = null
    return value
  })
}
