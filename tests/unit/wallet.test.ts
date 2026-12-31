import { expect, test } from 'vitest'
import { walletOperations } from '../../src/modules/finance/application/finance-wallet.services'
import { canIssueContribution } from '../../src/modules/finance/domain/finance-issuance.policies'
import { walletId } from '../../src/modules/finance/domain/finance-wallet.aggregates'
import type { WalletStore } from '../../src/modules/finance/ports/finance-wallet.ports'

test('four owner kinds have distinct deterministic keys and retired kinds fail closed', () => {
  expect(
    new Set([
      walletId({ kind: 'platform' }),
      walletId({ kind: 'enterprise', enterpriseId: 'x' }),
      walletId({ kind: 'organization', organizationId: 'x' }),
      walletId({ kind: 'account', accountId: 'x' }),
    ]).size,
  ).toBe(4)
  for (const kind of ['team', 'enterprise-team', 'repository'])
    expect(() => walletId(JSON.parse(JSON.stringify({ kind })))).toThrow()
})

test('wallet service checks authorization, budget capacity, and rejects replay conflicts', async () => {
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
  const org = { kind: 'organization', organizationId: 'o' } as const
  const account = { kind: 'account', accountId: 'a' } as const
  await expect(denied.create(platform)).rejects.toThrow('Denied')
  await ops.create(account)
  await ops.create(org)
  await expect(denied.issue('i', 100, 'issuer')).rejects.toThrow('Denied')
  expect(await ops.get(platform)).toBeNull()
  expect((await ops.issue('i', 100, 'issuer')).actorAccountId).toBe('issuer')
  expect((await ops.get(platform))?.balance).toBe(100)
  await ops.issue('i', 100, 'issuer')
  await expect(ops.issue('i', 100, 'other')).rejects.toThrow('conflict')
  await ops.transfer('t', platform, account, 40, 'actor')
  await ops.transfer('t', platform, account, 40, 'actor')
  await expect(ops.transfer('t', platform, account, 41, 'actor')).rejects.toThrow('conflict')
  await expect(ops.transfer('x', account, platform, 41, 'actor')).rejects.toThrow()
  await expect(denied.transfer('x', account, platform, 1, 'actor')).rejects.toThrow('Denied')
  await ops.transfer('org-fund', platform, org, 50, 'actor')
  await ops.allocate(org, 'b1', { kind: 'team', id: 'team-1' }, 30, 'actor')
  await expect(
    ops.allocate(org, 'b2', { kind: 'repository', id: 'repo-1' }, 21, 'actor'),
  ).rejects.toThrow()
  await expect(ops.transfer('org-over', org, account, 21, 'actor')).rejects.toThrow()
  expect((await ops.create(account)).balance).toBe(40)
  expect((await ops.get(platform))?.balance).toBe(10)
  expect((await ops.get(org))?.balance).toBe(50)
  expect(records.size).toBe(3)
})

test('issuance policy fails closed and requires the active configured account', () => {
  expect(canIssueContribution(undefined, 'issuer', true)).toBe(false)
  expect(canIssueContribution('issuer', 'other', true)).toBe(false)
  expect(canIssueContribution('issuer', 'issuer', false)).toBe(false)
  expect(canIssueContribution('issuer', 'issuer', true)).toBe(true)
})
