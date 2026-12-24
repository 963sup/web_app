import { issueContribution } from '../../src/interfaces/web/governance.server'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { withWalletOperations } from '../../src/modules/operations/infrastructure/operations-wallet.di'
import type { walletOperations } from '../../src/modules/operations/application/operations-wallet.services'
import type { WalletAuthorization } from '../../src/modules/operations/ports/operations-wallet.ports'
import { walletId } from '../../src/modules/operations/domain/operations-wallet.aggregates'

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
    await run((ops) => ops.transfer(id + '-t', platform, account, 40))
    await run((ops) => ops.transfer(id + '-t', platform, account, 40))
    await expect(run((ops) => ops.transfer(id + '-bad', account, platform, 41))).rejects.toThrow()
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
      .set({ id: 'platform', owner: platform, balance: initial })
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
