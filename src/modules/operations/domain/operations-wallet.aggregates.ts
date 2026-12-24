import { contribution, positiveContribution } from './operations-contribution.value-objects'

export type WalletOwner =
  | Readonly<{ kind: 'platform' }>
  | Readonly<{ kind: 'enterprise'; enterpriseId: string }>
  | Readonly<{ kind: 'organization'; organizationId: string }>
  | Readonly<{ kind: 'account'; accountId: string }>

export type BudgetTarget = Readonly<{ kind: 'team' | 'enterprise-team' | 'repository'; id: string }>
export type Budget = Readonly<{
  id: string
  target: BudgetTarget
  allocated: number
  spent: number
  closed: boolean
  closedBy?: string
  actorAccountId: string
}>
export type Wallet = Readonly<{
  id: string
  owner: WalletOwner
  balance: number
  budgets: ReadonlyArray<Budget>
}>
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
    default:
      throw Error('Invalid owner')
  }
  if (parts.some((part) => typeof part !== 'string' || !part.trim() || part.length > 200))
    throw Error('Invalid owner')
  return [owner.kind, ...parts.map((part) => encodeURIComponent(part))].join(':')
}
export function createWallet(id: string, owner: WalletOwner): Wallet {
  if (id !== walletId(owner)) throw Error('Invalid wallet identity')
  return { id, owner: { ...owner }, balance: 0, budgets: [] }
}
export function available(wallet: Wallet): number {
  return contribution(
    contribution(wallet.balance) -
      wallet.budgets.reduce(
        (sum, b) => contribution(sum + (b.closed ? 0 : contribution(b.allocated - b.spent))),
        0,
      ),
  )
}
function validateBudget(wallet: Wallet, b: Budget) {
  if (
    !b.id.trim() ||
    !b.target.id.trim() ||
    !b.actorAccountId.trim() ||
    typeof b.closed !== 'boolean' ||
    (b.closed ? typeof b.closedBy !== 'string' || !b.closedBy.trim() : b.closedBy !== undefined) ||
    contribution(b.spent) > positiveContribution(b.allocated) ||
    !(wallet.owner.kind === 'enterprise'
      ? b.target.kind === 'enterprise-team'
      : wallet.owner.kind === 'organization' && ['team', 'repository'].includes(b.target.kind))
  )
    throw Error('Invalid budget')
}
export function restoreWallet(
  id: string,
  owner: WalletOwner,
  balance: number,
  budgets: ReadonlyArray<Budget>,
): Wallet {
  const wallet = { ...createWallet(id, owner), balance: contribution(balance), budgets }
  if (!Array.isArray(budgets) || new Set(budgets.map((b) => b.id)).size !== budgets.length)
    throw Error('Invalid budgets')
  for (const b of budgets) validateBudget(wallet, b)
  available(wallet)
  return wallet
}
export function allocateBudget(
  wallet: Wallet,
  id: string,
  target: BudgetTarget,
  amount: number,
  actorAccountId: string,
): Wallet {
  const budget = {
    id,
    target: { ...target },
    allocated: positiveContribution(amount),
    spent: 0,
    closed: false,
    actorAccountId,
  }
  validateBudget(wallet, budget)
  if (wallet.budgets.some((b) => b.id === id) || amount > available(wallet))
    throw Error('Invalid allocation')
  return { ...wallet, budgets: [...wallet.budgets, budget] }
}
export function closeBudget(wallet: Wallet, id: string, actorAccountId: string): Wallet {
  if (!actorAccountId.trim() || !wallet.budgets.some((b) => b.id === id && !b.closed))
    throw Error('Invalid budget closure')
  return {
    ...wallet,
    budgets: wallet.budgets.map((b) =>
      b.id === id ? { ...b, closed: true, closedBy: actorAccountId } : b,
    ),
  }
}
export function debit(wallet: Wallet, amount: number, budgetId?: string): Wallet {
  positiveContribution(amount)
  if (budgetId === undefined) {
    if (amount > available(wallet)) throw Error('Insufficient available funds')
    return { ...wallet, balance: contribution(wallet.balance - amount) }
  }
  const budget = wallet.budgets.find((b) => b.id === budgetId)
  if (!budget || budget.closed || amount > budget.allocated - budget.spent)
    throw Error('Insufficient budget')
  const next = {
    ...wallet,
    balance: contribution(wallet.balance - amount),
    budgets: wallet.budgets.map((b) => (b.id === budgetId ? { ...b, spent: b.spent + amount } : b)),
  }
  available(next)
  return next
}
