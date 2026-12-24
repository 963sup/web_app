import { expect, it } from 'vitest'
import { settlementOperations } from '../../src/modules/operations/application/operations-settlement.services'
import { jobGrade } from '../../src/modules/operations/domain/operations-job-grade.aggregates'
import {
  decideCompensation,
  proposeCompensation,
} from '../../src/modules/operations/domain/operations-compensation.aggregates'
import {
  clockIn,
  clockOut,
} from '../../src/modules/operations/domain/operations-attendance.aggregates'
import {
  createWallet,
  walletId,
} from '../../src/modules/operations/domain/operations-wallet.aggregates'
import type { Wallet } from '../../src/modules/operations/domain/operations-wallet.aggregates'
import type { Settlement } from '../../src/modules/operations/domain/operations-settlement.aggregates'
import type { WalletStore } from '../../src/modules/operations/ports/operations-wallet.ports'
import type { CompensationStore } from '../../src/modules/operations/ports/operations-compensation.ports'

it('settles completed attendance, rejects premature payment, and pays only once', async () => {
  const grade = jobGrade({
    id: 'g',
    organizationId: 'o',
    code: 'G1',
    name: 'G1',
    rank: 1,
    description: '',
  })
  const band = {
    organizationId: 'o',
    jobGradeId: 'g',
    versionId: 'v1',
    minimum: 100,
    midpoint: 150,
    maximum: 200,
  }
  const compensation = decideCompensation(
    proposeCompensation(
      {
        id: 'c',
        organizationId: 'o',
        accountId: 'a',
        membershipRevision: 'm1',
        jobGradeId: 'g',
        rate: 150,
        effectiveFrom: 10,
      },
      grade,
      band,
      'manager',
      0,
    ),
    'approved',
    'owner',
    1,
    'ok',
  )
  const attendance = clockOut(clockIn('at', 'o', 'a', 's', 'r', 10, 'm1'), 28800010)
  const source: CompensationStore = {
    grade: () => Promise.resolve(grade),
    gradeByCode: () => Promise.resolve(grade),
    createGrade: () => {},
    load: () => Promise.resolve(compensation),
    create: () => {},
    save: () => {},
    versions: () => Promise.resolve([compensation]),
    attendance: () => Promise.resolve(attendance),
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
    [walletId(org), { ...createWallet(walletId(org), org), balance: 2000 }],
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
  const manager = settlementOperations(
    store,
    walletStore,
    () => Promise.resolve(true),
    () => Promise.resolve(true),
    'manager',
    source,
  )
  const owner = settlementOperations(
    store,
    walletStore,
    () => Promise.resolve(true),
    () => Promise.resolve(true),
    'owner',
    source,
  )
  expect((await manager.propose('at', 28800010)).amount).toBe(1200)
  await expect(manager.pay('at', 28800011)).rejects.toThrow()
  await expect(manager.propose('at', 28800011)).rejects.toThrow()
  await owner.decide('at', 'approved', 28800011, 'ok')
  await owner.pay('at', 28800012)
  await owner.pay('at', 28800013)
  expect(balances.get(walletId(org))?.balance).toBe(800)
  expect(balances.get(walletId(account))?.balance).toBe(1200)
  expect(transactions.size).toBe(1)
})
