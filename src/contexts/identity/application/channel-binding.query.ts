import type { AccountChannelLookup } from '../contracts/channel-binding.query.contract'
import { accountId } from '../domain/account-id.vo'
import type { AccountRepository } from '../domain/account.repository'

export function channelBindingQuery(
  accounts: Pick<AccountRepository, 'load'>,
): AccountChannelLookup {
  return async (id) => {
    try {
      const account = await accounts.load(accountId(id))
      if (!account) return null
      const channels = account.bindings
        .filter(
          (entry): entry is typeof entry & {
            identity: { provider: 'line' | 'telegram'; issuer: string; subject: string }
          } => entry.identity.provider === 'line' || entry.identity.provider === 'telegram',
        )
        .map((entry) => ({
          provider: entry.identity.provider,
          issuer: entry.identity.issuer,
          subject: entry.identity.subject,
        }))
      return {
        accountId: account.id,
        active: account.status === 'active',
        handle: account.handle ?? null,
        channels,
      }
    } catch {
      return null
    }
  }
}
