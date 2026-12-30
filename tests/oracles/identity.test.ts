import { expect, test } from 'vitest'
import { externalIdentity } from '../../src/modules/identity/domain/identity-external-identity.value-objects'
import { accountId } from '../../src/modules/identity/domain/identity-account-id.value-objects'
import {
  access,
  bind,
  changePins,
  register,
  unbind,
} from '../../src/modules/identity/domain/identity-account.aggregates'
import { exchangeAccount } from '../../src/modules/identity/application/identity-exchange.commands'
import type { Account } from '../../src/modules/identity/domain/identity-account.aggregates'

const a = accountId('7e12fa58-6eee-4caa-8d49-576bf09266cb')
const b = accountId('a84ee8fa-2a10-4c93-a0f5-bcd47ad53ec0')
const x = externalIdentity('line', 'one', '123')
const y = externalIdentity('telegram', 'one', '123')
const z = externalIdentity('line', 'two', '123')
test('identity equality includes authority and provider, never just subject', () => {
  expect(new Set([x.key, y.key, z.key]).size).toBe(3)
  expect(() => externalIdentity('line', 'one', ' ')).toThrow()
  expect(() => accountId('not-a-uuid')).toThrow()
})
test('owner only, active only, retain one credential, retries preserve binding', () => {
  const first = register(a, x, 100)
  expect(() => unbind(first, a, x)).toThrow()
  expect(() => bind(first, b, y, 101)).toThrow()
  expect(() => bind(first, a, y, 99)).toThrow()
  const second = bind(first, a, y, 101)
  expect(bind(second, a, y, 102)).toEqual(second)
  expect(unbind(second, a, y)).toEqual(first)
  expect(first.bindings).toHaveLength(1)
  for (const status of ['active', 'suspended'] as const) {
    for (const actor of [a, b]) {
      const account = { ...first, status }
      expect(access(account, actor)).toBe(status === 'active' && actor === a)
      if (status === 'suspended') expect(() => bind(account, actor, y, 101)).toThrow()
    }
  }
})
test('login auto-creates an account on first use, reuses existing owner, and rejects suspended accounts', async () => {
  const rows = new Map<string, Account>()
  let owner: ReturnType<typeof accountId> | null = null
  const repo = () => ({
    owner,
    load: (id: ReturnType<typeof accountId>) => Promise.resolve(rows.get(id) ?? null),
    save: (account: Account) => {
      owner ??= account.id
      rows.set(account.id, account)
    },
  })
  const created = await exchangeAccount(repo(), 'login', x, null, 100)
  expect(owner).toBe(created)
  expect(await exchangeAccount(repo(), 'login', x, null, 101)).toBe(created)
  rows.set(created, { ...rows.get(created)!, status: 'suspended' })
  await expect(exchangeAccount(repo(), 'login', x, null, 102)).rejects.toThrow()
})

test('only the active owner can edit favorites and overflow never evicts an existing pin', () => {
  const pins = Array.from({ length: 20 }, (_, i) => '/explore?q=' + i)
  const account = { ...register(a, x, 100), pins: [...pins] }
  const mobile = { ...account, pins: ['/dev/one', '/profile', '/dev/two', '/explore?q=demo'] }
  expect(changePins(mobile, a, 'up', '/dev/two', '/dev/one').pins).toEqual([
    '/dev/two',
    '/profile',
    '/dev/one',
    '/explore?q=demo',
  ])
  for (const invalid of ['/dev/unknown', '/explore?q=demo', '/dev/one'])
    expect(() => changePins(mobile, a, 'down', '/dev/two', invalid)).toThrow()
  const mixed = { ...account, pins: [pins[0], '/notifications', pins[1]] }
  expect(changePins(mixed, a, 'up', pins[1]).pins).toEqual([pins[1], '/notifications', pins[0]])
  expect(() => changePins(mixed, a, 'down', '/notifications')).toThrow()
  expect(() => changePins(account, b, 'remove', pins[0])).toThrow()
  expect(() => changePins({ ...account, status: 'suspended' }, a, 'add', pins[0])).toThrow()
  expect(() => changePins(account, a, 'add', '/notifications')).toThrow()
  expect(() => changePins(account, a, 'up', pins[0])).toThrow()
  expect(() => changePins(account, a, 'down', pins[19])).toThrow()
  expect(changePins(account, a, 'add', pins[1]).pins).toEqual(pins)
  expect(changePins(account, a, 'up', pins[1]).pins).toEqual([pins[1], pins[0], ...pins.slice(2)])
  expect(account.pins).toEqual(pins)
})
