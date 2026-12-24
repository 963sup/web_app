import { canIssueContribution } from '../../src/modules/operations/domain/operations-issuance.policies'
import { expect, test } from 'vitest'
import { walletOperations } from '../../src/modules/operations/application/operations-wallet.services'
import { walletId } from '../../src/modules/operations/domain/operations-wallet.aggregates'
import type { WalletStore } from '../../src/modules/operations/ports/operations-wallet.ports'

test('seven owner kinds have distinct deterministic keys', () => {
  const ids = [
    walletId({ kind: 'platform' }),
    walletId({ kind: 'enterprise', enterpriseId: 'x' }),
    walletId({ kind: 'organization', organizationId: 'x' }),
    walletId({ kind: 'account', accountId: 'x' }),
    walletId({ kind: 'repository', repositoryId: 'x' }),
    walletId({ kind: 'team', organizationId: 'x', teamId: 'y' }),
    walletId({ kind: 'enterprise-team', enterpriseId: 'x', teamId: 'y' }),
  ]
  expect(new Set(ids).size).toBe(7)
  expect(walletId({ kind: 'team', organizationId: 'a:b', teamId: 'c' })).not.toBe(
    walletId({ kind: 'team', organizationId: 'a', teamId: 'b:c' }),
  )
})
test('wallet service checks authorization and rejects replay conflicts', async () => {
  const wallets = new Map<string, NonNullable<Awaited<ReturnType<WalletStore['load']>>>>()
  const records = new Map<
    string,
    NonNullable<Awaited<ReturnType<WalletStore['loadTransaction']>>>
  >()
  const store: WalletStore = {
    load: (id) => Promise.resolve(wallets.get(id) ?? null),
    loadTransaction: (id) => Promise.resolve(records.get(id) ?? null),
    create: (wallet) => {
      wallets.set(wallet.id, wallet)
    },
    save: (wallet) => {
      wallets.set(wallet.id, wallet)
    },
    record: (transaction) => {
      records.set(transaction.id, transaction)
    },
  }
  const ops = walletOperations(store, () => Promise.resolve(true))
  const denied = walletOperations(store, () => Promise.resolve(false))
  const platform = { kind: 'platform' } as const
  const account = { kind: 'account', accountId: 'a' } as const
  await expect(denied.create(platform)).rejects.toThrow('Denied')
  await ops.create(account)
  await expect(denied.issue('i', 100, 'issuer')).rejects.toThrow('Denied')
  expect(await ops.get(platform)).toBeNull()
  expect((await ops.issue('i', 100, 'issuer')).actorAccountId).toBe('issuer')
  expect((await ops.get(platform))?.balance).toBe(100)
  await ops.issue('i', 100, 'issuer')
  await expect(ops.issue('i', 100, 'other')).rejects.toThrow('conflict')
  await ops.transfer('t', platform, account, 40)
  await ops.transfer('t', platform, account, 40)
  await expect(ops.transfer('t', platform, account, 41)).rejects.toThrow('conflict')
  await expect(ops.transfer('x', account, platform, 41)).rejects.toThrow()
  await expect(denied.transfer('x', account, platform, 1)).rejects.toThrow('Denied')
  expect((await ops.create(account)).balance).toBe(40)
  expect((await ops.get(platform))?.balance).toBe(60)
  expect(records.size).toBe(2)
})

test('issuance policy fails closed and requires the active configured account', () => {
  expect(canIssueContribution(undefined, 'issuer', true)).toBe(false)
  expect(canIssueContribution('issuer', 'other', true)).toBe(false)
  expect(canIssueContribution('issuer', 'issuer', false)).toBe(false)
  expect(canIssueContribution('issuer', 'issuer', true)).toBe(true)
})
