import { expect, test } from 'vitest'
import { login } from '../../src/contexts/organization/domain/organization-login.value-objects'
import { transition } from '../../src/contexts/organization/domain/organization-membership.aggregates'
import { respond } from '../../src/contexts/organization/domain/organization-invitation.aggregates'

test('canonical namespace and owner conservation', () => {
  expect(login('Team-1')).toBe('team-1')
  for (const bad of ['', 'a/b', '-abc', 'a--b', 'a-', 'a'.repeat(40)])
    expect(() => login(bad)).toThrow()
  for (const next of ['member', 'remove'] as const) {
    expect(() => transition('owner', 'owner', next, 1)).toThrow()
    expect(transition('owner', 'owner', next, 2)).toBe(1)
  }
  expect(() => transition('member', 'member', 'owner', 1)).toThrow()
  expect(transition('owner', 'member', 'owner', 1)).toBe(2)
})
test('only named recipient before expiry, terminal states cannot grant again', () => {
  const invite = { target: 'a', expires: 100, status: 'pending' as const }
  expect(respond(invite, 'a', 99, 'accept')).toBe('accepted')
  for (const now of [100, 101]) expect(() => respond(invite, 'a', now, 'accept')).toThrow()
  expect(() => respond(invite, 'b', 99, 'accept')).toThrow()
  for (const status of ['declined', 'revoked'] as const)
    expect(() => respond({ ...invite, status }, 'a', 99, 'accept')).toThrow()
})
