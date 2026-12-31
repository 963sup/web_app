import { issueContribution } from '../../src/interfaces/web/operations.server'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { withWalletOperations } from '../../src/modules/finance/infrastructure/finance-wallet.di'
import type { walletOperations } from '../../src/modules/finance/application/finance-wallet.services'
import type { WalletAuthorization } from '../../src/modules/finance/ports/finance-wallet.ports'
import { walletId } from '../../src/modules/finance/domain/finance-wallet.aggregates'

test('wallet uniqueness, issuance, atomic transfer, replay and denial', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^(localhost|127[.]0[.]0[.]1):18080$/)
  const db = connectFirebase('demo-web-app').firestore
  const id = crypto.randomUUID()
  const platform = { kind: 'platform' } as const
  const account = { kind: 'account', accountId: id } as const
  const allow: WalletAuthorization = () => Promise.resolve(true)
  const deny: WalletAuthorization = () => Promise.resolve(false)
  const run = <T>(fn: (ops: ReturnType<typeof walletOperations>) => Promise<T>, auth = allow) =>
    withWalletOperations(() => auth, fn)
  await run((ops) => ops.create(platform))
  const initial = (await run((ops) => ops.get(platform)))!.balance
  try {
    const created = await Promise.all([
      run((ops) => ops.create(account)),
      run((ops) => ops.create(account)),
    ])
    expect(created[0]).toEqual(created[1])
    expect(created[0].balance).toBe(0)
    await expect(run((ops) => ops.issue(id, 100, 'issuer'), deny)).rejects.toThrow('Denied')
    await run((ops) => ops.issue(id, 100, 'issuer'))
    await run((ops) => ops.issue(id, 100, 'issuer'))
    await expect(run((ops) => ops.issue(id, 101, 'issuer'))).rejects.toThrow('conflict')
    await run((ops) => ops.transfer(id + '-t', platform, account, 40, 'actor'))
    await run((ops) => ops.transfer(id + '-t', platform, account, 40, 'actor'))
    await expect(
      run((ops) => ops.transfer(id + '-t', platform, account, 40, 'actor'), deny),
    ).rejects.toThrow('Denied')
    await expect(
      run((ops) => ops.transfer(id + '-bad', account, platform, 41, 'actor')),
    ).rejects.toThrow()
    expect((await run((ops) => ops.get(account)))?.balance).toBe(40)
    expect((await run((ops) => ops.get(platform)))?.balance).toBe(initial + 60)
    expect(
      (
        await db
          .collection('operationsTransactions')
          .doc(id + '-bad')
          .get()
      ).exists,
    ).toBe(false)
  } finally {
    await db.collection('operationsWallets').doc(walletId(account)).delete()
    await db
      .collection('operationsWallets')
      .doc(walletId(platform))
      .set({ id: 'platform', owner: platform, balance: initial, budgets: [] })
    await db.collection('operationsTransactions').doc(id).delete()
    await db
      .collection('operationsTransactions')
      .doc(id + '-t')
      .delete()
  }
})

test('trusted issuance rejects an unverified session', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  await expect(issueContribution(crypto.randomUUID(), crypto.randomUUID(), 1)).rejects.toThrow(
    'Denied',
  )
})

test('concurrent reservations cannot overcommit a wallet and spending is replay safe', async () => {
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  const db = connectFirebase('demo-web-app').firestore
  const id = crypto.randomUUID()
  const org = { kind: 'organization', organizationId: id } as const
  const account = { kind: 'account', accountId: id } as const
  const orgRef = db.collection('operationsWallets').doc(walletId(org))
  const accountRef = db.collection('operationsWallets').doc(walletId(account))
  const transactionRef = db.collection('operationsTransactions').doc(id)
  const run = <T>(fn: (ops: ReturnType<typeof walletOperations>) => Promise<T>) =>
    withWalletOperations(() => () => Promise.resolve(true), fn)
  try {
    await orgRef.create({ id: walletId(org), owner: org, balance: 100, budgets: [] })
    await run((ops) => ops.create(account))
    const results = await Promise.allSettled(
      ['a', 'b'].map((b) =>
        run((ops) => ops.allocate(org, b, { kind: 'team', id: b }, 80, 'actor')),
      ),
    )
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const budget = (await run((ops) => ops.get(org)))!.budgets[0]
    await expect(run((ops) => ops.transfer(id, org, account, 21, 'actor'))).rejects.toThrow()
    await run((ops) => ops.transfer(id, org, account, 80, 'actor', budget.id))
    await run((ops) => ops.transfer(id, org, account, 80, 'actor', budget.id))
    expect((await run((ops) => ops.get(org)))?.balance).toBe(20)
    expect((await run((ops) => ops.get(account)))?.balance).toBe(80)
    expect((await run((ops) => ops.get(org)))?.budgets[0]?.spent).toBe(80)
  } finally {
    await orgRef.delete()
    await accountRef.delete()
    await transactionRef.delete()
  }
})
