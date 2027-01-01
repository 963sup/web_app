import { expect, test, vi } from 'vitest'
import { createRequestContext as authorizePrincipal } from '../../src/platform/request/context.server'
import { resolvePrincipal } from '../../src/platform/session/principal.server'
import type { VerifiedSession } from '../../src/platform/session/principal.server'
import type { Principal } from '../../src/platform/request/context.contract'

function createRequestContext(
  requestId: string,
  session: VerifiedSession | null,
  now: number,
  decide: (principal: Principal) => boolean | Promise<boolean>,
) {
  return authorizePrincipal(requestId, resolvePrincipal(session, now), decide)
}

const session = { userId: 'u1', issuedAtMs: 100, expiresAtMs: 200, revoked: false }
test('only active, verified sessions reach the owner decision', async () => {
  const decide = vi.fn(() => true)
  for (const sample of [
    null,
    { ...session, revoked: true },
    { ...session, userId: ' ' },
    { ...session, expiresAtMs: NaN },
    { ...session, issuedAtMs: 101 },
  ]) {
    expect(await createRequestContext('r', sample, 100, decide)).toBeNull()
  }
  for (const now of [99, 200, 201, NaN])
    expect(await createRequestContext('r', session, now, decide)).toBeNull()
  expect(decide).not.toHaveBeenCalled()
  expect(await createRequestContext('r', session, 100, decide)).toEqual({
    requestId: 'r',
    principal: { userId: 'u1' },
  })
  expect(decide).toHaveBeenCalledWith({ userId: 'u1' })
  expect(await createRequestContext('r', session, 199, () => false)).toBeNull()
  await expect(createRequestContext(' ', session, 150, decide)).rejects.toThrow(
    'Missing request ID',
  )
})
test('concurrent requests isolate principals and propagate policy failures', async () => {
  const [a, b] = await Promise.all(
    ['a', 'b'].map((id) =>
      createRequestContext(id, { ...session, userId: id }, 150, (p) =>
        Promise.resolve(p.userId === id),
      ),
    ),
  )
  expect(a?.principal?.userId).toBe('a')
  expect(b?.principal?.userId).toBe('b')
  expect(Object.isFrozen(a)).toBe(true)
  expect(Object.isFrozen(a?.principal)).toBe(true)
  await expect(
    createRequestContext('r', session, 150, () => Promise.reject(new Error('unavailable'))),
  ).rejects.toThrow('unavailable')
})
