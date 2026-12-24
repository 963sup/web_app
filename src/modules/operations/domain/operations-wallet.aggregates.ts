import { contribution } from './operations-contribution.value-objects'

export type WalletOwner =
  | Readonly<{ kind: 'platform' }>
  | Readonly<{ kind: 'enterprise'; enterpriseId: string }>
  | Readonly<{ kind: 'organization'; organizationId: string }>
  | Readonly<{ kind: 'account'; accountId: string }>
  | Readonly<{ kind: 'repository'; repositoryId: string }>
  | Readonly<{ kind: 'team'; organizationId: string; teamId: string }>
  | Readonly<{ kind: 'enterprise-team'; enterpriseId: string; teamId: string }>

export type Wallet = Readonly<{ id: string; owner: WalletOwner; balance: number }>
export function walletId(owner: WalletOwner): string {
  let parts: Array<string>
  switch (owner.kind) {
    case 'platform':
      parts = []
      break
    case 'enterprise':
      parts = [owner.enterpriseId]
      break
    case 'organization':
      parts = [owner.organizationId]
      break
    case 'account':
      parts = [owner.accountId]
      break
    case 'repository':
      parts = [owner.repositoryId]
      break
    case 'team':
      parts = [owner.organizationId, owner.teamId]
      break
    case 'enterprise-team':
      parts = [owner.enterpriseId, owner.teamId]
      break
    default:
      throw Error('Invalid owner')
  }
  if (parts.some((part) => typeof part !== 'string' || !part.trim() || part.length > 200))
    throw Error('Invalid owner')
  return [owner.kind, ...parts.map((part) => encodeURIComponent(part))].join(':')
}
export function createWallet(id: string, owner: WalletOwner): Wallet {
  if (!id.trim()) throw Error('Invalid wallet')
  walletId(owner)
  return { id, owner: { ...owner }, balance: 0 }
}
export function restoreWallet(id: string, owner: WalletOwner, balance: number): Wallet {
  if (id !== walletId(owner)) throw Error('Invalid wallet identity')
  return { ...createWallet(id, owner), balance: contribution(balance) }
}
