import { expect, it } from 'vitest'
import type { TimesheetSource } from '../../src/modules/timesheet/contracts'
import type { CompensationRatePort } from '../../src/modules/compensation/ports/compensation-rate.ports'
import { financeTransferPort } from '../../src/modules/finance/application/finance-wallet.services'
import { createWallet, walletId } from '../../src/modules/finance/domain/finance-wallet.aggregates'
import type { Wallet } from '../../src/modules/finance/domain/finance-wallet.aggregates'
import type { WalletStore } from '../../src/modules/finance/ports/finance-wallet.ports'
import { settlementOperations } from '../../src/modules/payroll/application/payroll-settlement.services'
import type { Settlement } from '../../src/modules/payroll/domain/payroll-settlement.aggregates'

function createFixture(initialOrgBalance: number) {
  const timesheetSource: TimesheetSource = {
    approved: (id) =>
      id === 'at'
        ? Promise.resolve({
            id: 'at',
            organizationId: 'o',
            accountId: 'a',
            membershipRevision: 'm1',
            startAt: 10,
            endAt: 28800010,
          })
        : Promise.resolve(null),
  }
  let rateResult: Awaited<ReturnType<CompensationRatePort['resolveForWindow']>> = {
    id: 'c',
    organizationId: 'o',
    accountId: 'a',
    membershipRevision: 'm1',
    rate: 150,
    effectiveFrom: 10,
  }
  const compensationRates: CompensationRatePort = {
    resolveForWindow: () => Promise.resolve(rateResult),
  }
  let settlement: Settlement | null = null
  const store = {
    load: () => Promise.resolve(settlement),
    create: (v: Settlement) => {
      settlement = v
    },
    save: (v: Settlement) => {
      settlement = v
    },
  }
  const org = { kind: 'organization', organizationId: 'o' } as const
  const account = { kind: 'account', accountId: 'a' } as const
  const balances = new Map<string, Wallet>([
    [walletId(org), { ...createWallet(walletId(org), org), balance: initialOrgBalance }],
    [walletId(account), createWallet(walletId(account), account)],
  ])
  const transactions = new Map<string, Parameters<WalletStore['record']>[0]>()
  const walletStore: WalletStore = {
    load: (id) => Promise.resolve(balances.get(id) ?? null),
    loadTransaction: (id) => Promise.resolve(transactions.get(id) ?? null),
    create: (v) => {
      balances.set(v.id, v)
    },
    save: (v) => {
      balances.set(v.id, v)
    },
    record: (v) => {
      transactions.set(v.id, v)
    },
  }
  const finance = financeTransferPort(walletStore, () => Promise.resolve(true))
  const manager = settlementOperations(
    store,
    finance,
    () => Promise.resolve(true),
    'manager',
    timesheetSource,
    compensationRates,
  )
  const owner = settlementOperations(
    store,
    finance,
    () => Promise.resolve(true),
    'owner',
    timesheetSource,
    compensationRates,
  )
  return {
    org,
    account,
    balances,
    transactions,
    manager,
    owner,
    getSettlement: () => settlement,
    setRateResult: (next: typeof rateResult) => {
      rateResult = next
    },
  }
}

it('settles completed sheet, rejects premature/self approval and duplicates, and pays once', async () => {
  const f = createFixture(2000)
  await expect(f.manager.propose('missing', 28800010)).rejects.toThrow('Denied')
  expect((await f.manager.propose('at', 28800010)).amount).toBe(1200)
  await expect(f.manager.pay('at', 28800011)).rejects.toThrow()
  await expect(f.manager.propose('at', 28800011)).rejects.toThrow('Settlement exists')
  await expect(f.manager.decide('at', 'approved', 28800011, 'self')).rejects.toThrow()
  await f.owner.decide('at', 'approved', 28800011, 'ok')
  await expect(f.owner.pay('at', 28800012)).rejects.toThrow('Independent payment required')
  await f.manager.pay('at', 28800012)
  await f.manager.pay('at', 28800013)
  expect(f.balances.get(walletId(f.org))?.balance).toBe(800)
  expect(f.balances.get(walletId(f.account))?.balance).toBe(1200)
  expect(f.transactions.size).toBe(1)
  expect(f.getSettlement()?.payment?.transactionId).toBe('settlement-at')
})

it('rejects changing compensation mid-window and leaves settlement unpaid when balance is insufficient', async () => {
  const f = createFixture(500)
  f.setRateResult(null)
  await expect(f.manager.propose('at', 28800010)).rejects.toThrow(
    'Missing or changing compensation',
  )
  f.setRateResult({
    id: 'c',
    organizationId: 'o',
    accountId: 'a',
    membershipRevision: 'm1',
    rate: 150,
    effectiveFrom: 10,
  })
  await f.manager.propose('at', 28800010)
  await f.owner.decide('at', 'approved', 28800011, 'ok')
  await expect(f.manager.pay('at', 28800012)).rejects.toThrow()
  expect(f.getSettlement()?.payment).toBeUndefined()
  expect(f.balances.get(walletId(f.org))?.balance).toBe(500)
  expect(f.balances.get(walletId(f.account))?.balance).toBe(0)
  expect(f.transactions.size).toBe(0)
})
