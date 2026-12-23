import { expect, test } from 'vitest'
import { externalIdentity } from '../../src/contexts/identity/domain/external-identity.vo'
import { accountId } from '../../src/contexts/identity/domain/account-id.vo'
import {
  access,
  bind,
  register,
  unbind,
} from '../../src/contexts/identity/domain/account.aggregate'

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
