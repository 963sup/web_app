import { createWallet, walletId } from '../domain/operations-wallet.aggregates'
import { issue, transfer } from '../domain/operations-transaction.aggregates'
import type { WalletOwner } from '../domain/operations-wallet.aggregates'
import type { WalletAuthorization, WalletStore } from '../ports/operations-wallet.ports'

export function walletOperations(store: WalletStore, authorize: WalletAuthorization) {
  async function requireWallet(owner: WalletOwner) {
    const wallet = await store.load(walletId(owner))
    if (!wallet) throw Error('Wallet not found')
    return wallet
  }
  function validateId(id: string) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw Error('Invalid transaction id')
  }
  return {
    async create(owner: WalletOwner) {
      if (!(await authorize({ action: 'create', owner }))) throw Error('Denied')
      const id = walletId(owner)
      const existing = await store.load(id)
      if (existing) return existing
      const wallet = createWallet(id, owner)
      store.create(wallet)
      return wallet
    },
    async get(owner: WalletOwner) {
      if (!(await authorize({ action: 'read', owner }))) throw Error('Denied')
      return store.load(walletId(owner))
    },
    async issue(id: string, amount: number, actorAccountId: string) {
      validateId(id)
      const owner = { kind: 'platform' } as const
      if (!actorAccountId.trim() || !(await authorize({ action: 'issue', owner, actorAccountId })))
        throw Error('Denied')
      const existing = await store.load(walletId(owner))
      const target = existing ?? createWallet(walletId(owner), owner)
      const prior = await store.loadTransaction(id)
      if (prior) {
        if (
          !existing ||
          prior.kind !== 'issuance' ||
          prior.actorAccountId !== actorAccountId ||
          prior.to !== target.id ||
          prior.amount !== amount
        )
          throw Error('Transaction id conflict')
        return prior
      }
      const result = issue(id, target, amount, walletId(owner), actorAccountId)
      store.record(result.transaction)
      if (existing) store.save(result.target)
      else store.create(result.target)
      return result.transaction
    },
    async transfer(id: string, sourceOwner: WalletOwner, targetOwner: WalletOwner, amount: number) {
      validateId(id)
      if (!(await authorize({ action: 'transfer', owner: sourceOwner, target: targetOwner })))
        throw Error('Denied')
      const source = await requireWallet(sourceOwner)
      const target = await requireWallet(targetOwner)
      const prior = await store.loadTransaction(id)
      if (prior) {
        if (
          prior.kind !== 'transfer' ||
          prior.from !== source.id ||
          prior.to !== target.id ||
          prior.amount !== amount
        )
          throw Error('Transaction id conflict')
        return prior
      }
      const result = transfer(id, source, target, amount)
      store.record(result.transaction)
      store.save(result.source)
      store.save(result.target)
      return result.transaction
    },
  }
}
