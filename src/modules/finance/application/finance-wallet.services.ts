import {
  allocateBudget,
  closeBudget,
  createWallet,
  walletId,
} from '../domain/finance-wallet.aggregates'
import { issue, transfer } from '../domain/finance-transaction.aggregates'
import type { BudgetTarget, WalletOwner } from '../domain/finance-wallet.aggregates'
import type { WalletAuthorization, WalletStore } from '../ports/finance-wallet.ports'
import type { FinanceTransferPort } from '../ports/finance-transfer.ports'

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
    async allocate(
      owner: WalletOwner,
      id: string,
      target: BudgetTarget,
      amount: number,
      actorAccountId: string,
    ) {
      validateId(id)
      if (
        !actorAccountId.trim() ||
        !(await authorize({ action: 'allocate', owner, actorAccountId, budgetTarget: target }))
      )
        throw Error('Denied')
      const wallet = await requireWallet(owner)
      const next = allocateBudget(wallet, id, target, amount, actorAccountId)
      store.save(next)
      return next
    },
    async close(owner: WalletOwner, id: string, actorAccountId: string) {
      const wallet = await requireWallet(owner)
      const budget = wallet.budgets.find((b) => b.id === id)
      if (
        !budget ||
        !actorAccountId.trim() ||
        !(await authorize({ action: 'close', owner, actorAccountId, budgetTarget: budget.target }))
      )
        throw Error('Denied')
      const next = closeBudget(wallet, id, actorAccountId)
      store.save(next)
      return next
    },
    async transfer(
      id: string,
      sourceOwner: WalletOwner,
      targetOwner: WalletOwner,
      amount: number,
      actorAccountId: string,
      budgetId?: string,
    ) {
      validateId(id)
      const source = await requireWallet(sourceOwner)
      const budgetTarget = source.budgets.find((b) => b.id === budgetId)?.target
      if (
        !actorAccountId.trim() ||
        !(await authorize({
          action: 'transfer',
          owner: sourceOwner,
          target: targetOwner,
          actorAccountId,
          budgetId,
          budgetTarget,
        }))
      )
        throw Error('Denied')
      const target = await requireWallet(targetOwner)
      const prior = await store.loadTransaction(id)
      if (prior) {
        if (
          prior.kind !== 'transfer' ||
          prior.actorAccountId !== actorAccountId ||
          prior.budgetId !== budgetId ||
          prior.from !== source.id ||
          prior.to !== target.id ||
          prior.amount !== amount
        )
          throw Error('Transaction id conflict')
        return prior
      }
      const result = transfer(id, source, target, amount, actorAccountId, budgetId)
      store.record(result.transaction)
      store.save(result.source)
      store.save(result.target)
      return result.transaction
    },
  }
}

export function financeTransferPort(
  store: WalletStore,
  authorize: WalletAuthorization,
): FinanceTransferPort {
  const ops = walletOperations(store, authorize)
  return {
    hasTransaction: async (transactionId) => (await store.loadTransaction(transactionId)) !== null,
    async transfer({
      transactionId,
      sourceOrganizationId,
      targetAccountId,
      amount,
      actorAccountId,
    }) {
      const result = await ops.transfer(
        transactionId,
        { kind: 'organization', organizationId: sourceOrganizationId },
        { kind: 'account', accountId: targetAccountId },
        amount,
        actorAccountId,
      )
      return { id: result.id }
    },
  }
}
