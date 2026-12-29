import { createClientOnlyFn } from '@tanstack/react-start'
import { postIdentity } from '../web/workspace-api'

type LoginProvider = 'firebase' | 'line' | 'telegram'
type IdentitySession = {
  userId: string
  handle?: string | null
  providers: Array<LoginProvider>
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
  return postIdentity<IdentitySession | null>({ action, provider, credential })
}
