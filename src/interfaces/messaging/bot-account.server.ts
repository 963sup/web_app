import { withIdentityStores } from '../../modules/identity/infrastructure/identity-store.di'
import { resolveActiveBotAccount } from '../../modules/identity/application/identity-account.services'
import { digest } from '../../platform/session/session.server'

export async function botAccount(provider: 'line' | 'telegram', issuer: string, subject: string) {
  return withIdentityStores(async (accounts) =>
    Boolean(await resolveActiveBotAccount(accounts, digest, provider, issuer, subject)),
  )
}
