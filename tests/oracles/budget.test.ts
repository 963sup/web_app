import { expect, test } from 'vitest'
import fc from 'fast-check'
import {
  allocateBudget,
  available,
  closeBudget,
  createWallet,
  restoreWallet,
} from '../../src/modules/operations/domain/operations-wallet.aggregates'
import { transfer } from '../../src/modules/operations/domain/operations-transaction.aggregates'

test('reservations conserve assets and cannot be spent twice', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 100000 }),
      fc.integer({ min: 1, max: 100000 }),
      (balance, requested) => {
        const owner = { kind: 'organization', organizationId: 'o' } as const
        const wallet = { ...createWallet('organization:o', owner), balance }
        const target = createWallet('account:a', { kind: 'account', accountId: 'a' })
        const amount = Math.min(balance, requested)
        const reserved = allocateBudget(
          wallet,
          'b',
          { kind: 'team', id: 'immutable-team' },
          amount,
          'actor',
        )
        expect(reserved.balance).toBe(balance)
        expect(available(reserved)).toBe(balance - amount)
        expect(() => transfer('x', reserved, target, balance - amount + 1, 'actor')).toThrow()
        expect(() =>
          allocateBudget(
            reserved,
            'c',
            { kind: 'repository', id: 'r' },
            balance - amount + 1,
            'actor',
          ),
        ).toThrow()
        const paid = transfer('p', reserved, target, amount, 'actor', 'b')
        expect(paid.source.balance + paid.target.balance).toBe(balance)
        expect(available(paid.source)).toBe(balance - amount)
        expect(paid.source.budgets[0]?.spent).toBe(amount)
        expect(() => transfer('p2', paid.source, paid.target, 1, 'actor', 'b')).toThrow()
        expect(available(closeBudget(reserved, 'b', 'actor'))).toBe(balance)
        expect(() =>
          transfer('p3', closeBudget(reserved, 'b', 'actor'), target, 1, 'actor', 'b'),
        ).toThrow()
        expect(() => restoreWallet(wallet.id, owner, amount - 1, reserved.budgets)).toThrow()
      },
    ),
    { seed: 42 },
  )
})
