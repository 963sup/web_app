import { budgetId } from '../../src/modules/operations/domain/operations-resource.value-objects'
import { accountId } from '../../src/modules/identity/domain/identity-account-id.value-objects'
import { expect, test } from 'vitest'
import { getServices, withIdentity } from '../../src/interfaces/app/server/root.server'

test('malformed snapshots are rejected before use in all five contexts', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const db = getServices().firestore
  const user = crypto.randomUUID(),
    org = 'z' + user.slice(0, 8),
    owner = 'organization:' + org
  const cases: Array<[string, object, () => Promise<unknown>]> = [
    [
      'accounts/' + user,
      { id: user, status: 'active', registeredAt: 1, bindings: [] },
      () => withIdentity((a) => a.load(accountId(user))),
    ],
    [
      'memberships/' + org + '_' + user,
      { org, userId: crypto.randomUUID(), role: 'owner' },
      () => withIdentity((_a, _s, o) => o.member(org, user)),
    ],
    [
      'affiliations/' + org,
      { org, enterprise: 'corp', requester: user, id: user, active: 'false' },
      () => withIdentity((_a, _s, _o, _r, e) => e.link(org)),
    ],
    [
      'repositories/' + owner + ':demo',
      { owner, name: 'demo', description: '', repositoryId: user, internal: '' },
      () => withIdentity((_a, _s, _o, r) => r.load(owner, 'demo')),
    ],
    [
      'operations/' + org + '/budgets/' + user,
      {
        id: user,
        name: 'A',
        start: 1,
        end: 10,
        amount: 1,
        available: 2,
        currency: 'USD',
        closed: false,
      },
      () =>
        withIdentity((_a, _s, _o, _r, _e, stores) => stores(org).resources.budget(budgetId(user))),
    ],
  ]
  for (const [path, data, read] of cases) {
    const ref = db.doc(path)
    await ref.create(data)
    try {
      await expect(read()).rejects.toThrow()
    } finally {
      await ref.delete()
    }
  }
})
