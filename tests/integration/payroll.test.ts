import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { wallets } from '../../src/modules/finance/adapters/finance-wallet.outbound'
import { financeTransferPort } from '../../src/modules/finance/application/finance-wallet.services'
import { createWallet, walletId } from '../../src/modules/finance/domain/finance-wallet.aggregates'
import { settlements } from '../../src/modules/payroll/adapters/payroll-settlement.outbound'
import { executePayroll } from '../../src/modules/payroll/application/payroll-settlement.commands'
import { settlementOperations } from '../../src/modules/payroll/application/payroll-settlement.services'

test('aborted payroll rolls back both wallets and concurrent retries pay once', async ({
  onTestFinished,
}) => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  const db = connectFirebase('demo-web-app').firestore
  const id = crypto.randomUUID()
  const org = { kind: 'organization', organizationId: id } as const
  const account = { kind: 'account', accountId: id } as const
  const from = db.collection('operationsWallets').doc(walletId(org))
  const to = db.collection('operationsWallets').doc(walletId(account))
  const settlement = db.collection('operationsSettlements').doc(id)
  const payment = db.collection('operationsTransactions').doc('settlement-' + id)
  onTestFinished(async () => {
    await db.batch().delete(from).delete(to).delete(settlement).delete(payment).commit()
  })
  await db
    .batch()
    .create(from, { ...createWallet(from.id, org), balance: 100 })
    .create(to, createWallet(to.id, account))
    .create(settlement, {
      id,
      organizationId: id,
      accountId: id,
      timesheetId: id,
      compensationId: id,
      startAt: 1,
      endAt: 3600001,
      membershipRevision: 'm',
      durationMs: 3600000,
      rate: 30,
      amount: 30,
      approval: {
        status: 'approved',
        requestedBy: 'owner1',
        requestedAt: 1,
        decidedBy: 'independent',
        decidedAt: 2,
        reason: 'approved',
      },
    })
    .commit()
  const allow = () => Promise.resolve(true)
  const pay = (abort = false) =>
    db.runTransaction(async (tx) => {
      const result = await settlementOperations(
        settlements(db, tx),
        financeTransferPort(wallets(db, tx), allow),
        allow,
        'owner2',
      ).pay(id, 3)
      if (abort) throw Error('abort payout')
      return result.payment
    })
  const audits: Array<string | undefined> = []
  const command = (
    organizationId: string,
    action: 'paySettlement' | 'decideSettlement' | 'proposeSettlement',
  ) =>
    db.runTransaction((tx) =>
      executePayroll(
        action === 'decideSettlement'
          ? { organizationId, action, timesheetId: id, status: 'approved', reason: 'ok' }
          : { organizationId, action, timesheetId: id },
        {
          actor: 'owner2',
          now: 3,
          payments: settlements(db, tx),
          finance: financeTransferPort(wallets(db, tx), allow),
          permitted: allow,
          timesheetSource: {
            approved: () =>
              Promise.resolve({
                id,
                organizationId: id,
                accountId: id,
                membershipRevision: 'm',
                startAt: 1,
                endAt: 3600001,
              }),
          },
          compensationRates: {
            resolveForWindow: () => Promise.reject(Error('Unexpected rate read')),
          },
          writeAudit: (_action, _kind, _target, orgId) => audits.push(orgId),
        },
      ),
    )
  for (const action of ['paySettlement', 'decideSettlement', 'proposeSettlement'] as const)
    await expect(command('another-org', action)).rejects.toThrow('Denied')
  expect(audits).toEqual([])
  await expect(pay(true)).rejects.toThrow('abort payout')
  expect((await from.get()).get('balance')).toBe(100)
  expect((await to.get()).get('balance')).toBe(0)
  expect((await settlement.get()).get('payment')).toBeUndefined()
  expect((await payment.get()).exists).toBe(false)
  const [first, retry] = await Promise.all([pay(), pay()])
  await command(id, 'paySettlement')
  expect(audits).toEqual([id])
  expect(first?.transactionId).toBe(payment.id)
  expect(retry).toEqual(first)
  expect((await from.get()).get('balance')).toBe(70)
  expect((await to.get()).get('balance')).toBe(30)
  expect((await settlement.get()).get('payment')).toEqual(first)
  expect((await payment.get()).get('amount')).toBe(30)
})
