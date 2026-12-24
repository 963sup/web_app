import { contribution, positiveContribution } from './operations-contribution.value-objects'
import type { Wallet } from './operations-wallet.aggregates'

type Transaction = Readonly<{
  id: string
  kind: 'issuance' | 'transfer'
  actorAccountId?: string
  from?: string
  to: string
  amount: number
}>
// Pure transition plans only. A future trusted application must authorize, deduplicate
// and atomically persist the transaction and all affected wallets.
export function issue(
  id: string,
  target: Wallet,
  amount: number,
  platformWalletId: string,
  actorAccountId: string,
) {
  if (
    !actorAccountId.trim() ||
    !id.trim() ||
    target.owner.kind !== 'platform' ||
    target.id !== platformWalletId
  )
    throw Error('Invalid issuance destination')
  const transaction: Transaction = {
    id,
    kind: 'issuance',
    actorAccountId,
    to: target.id,
    amount: positiveContribution(amount),
  }
  return {
    transaction,
    target: { ...target, balance: contribution(contribution(target.balance) + amount) },
  }
}
export function transfer(id: string, source: Wallet, target: Wallet, amount: number) {
  if (!id.trim() || source.id === target.id) throw Error('Invalid transfer')
  const transaction: Transaction = {
    id,
    kind: 'transfer',
    from: source.id,
    to: target.id,
    amount: positiveContribution(amount),
  }
  return {
    transaction,
    source: { ...source, balance: contribution(contribution(source.balance) - amount) },
    target: { ...target, balance: contribution(contribution(target.balance) + amount) },
  }
}
