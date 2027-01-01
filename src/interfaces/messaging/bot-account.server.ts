import { resolveActiveBotAccount, withIdentityStores } from '../../modules/identity/server'
import { digest } from '../../platform/session/session.server'

export async function botAccount(provider: 'line' | 'telegram', issuer: string, subject: string) {
  return withIdentityStores(async (accounts) =>
    Boolean(await resolveActiveBotAccount(accounts, digest, provider, issuer, subject)),
  )
}
