export type WalletOwner =
  | Readonly<{ kind: 'platform' }>
  | Readonly<{ kind: 'enterprise'; enterpriseId: string }>
  | Readonly<{ kind: 'team'; organizationId: string; teamId: string }>
  | Readonly<{ kind: 'enterprise-team'; enterpriseId: string; teamId: string }>

export type Wallet = Readonly<{ id: string; owner: WalletOwner; balance: number }>
export function createWallet(id: string, owner: WalletOwner): Wallet {
  if (!id.trim() || Object.values(owner).some((value) => !value.trim()))
    throw Error('Invalid wallet')
  return { id, owner: { ...owner }, balance: 0 }
}
