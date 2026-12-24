import { accounts } from '../../src/modules/identity/adapters/identity-account.outbound'
import { registry } from '../../src/modules/organization/adapters/organization-organization.outbound'
import { groups } from '../../src/modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../src/modules/collaboration/adapters/collaboration-catalog.outbound'
import { operationsStore } from '../../src/modules/operations/infrastructure/operations-store.di'
import { budgetId } from '../../src/modules/operations/domain/operations-resource.value-objects'
import { accountId } from '../../src/modules/identity/domain/identity-account-id.value-objects'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('malformed snapshots are rejected before use in all five contexts', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const db = connectFirebase('demo-web-app').firestore
  const user = crypto.randomUUID(),
    org = 'z' + user.slice(0, 8),
    owner = 'organization:' + org
  const cases: Array<[string, object, () => Promise<unknown>]> = [
    [
      'accounts/' + user,
      { id: user, status: 'active', registeredAt: 1, bindings: [] },
      () => db.runTransaction((tx) => accounts(db, tx).load(accountId(user))),
    ],
    [
      'memberships/' + org + '_' + user,
      { org, userId: crypto.randomUUID(), role: 'owner' },
      () => db.runTransaction((tx) => registry(db, tx).member(org, user)),
    ],
    [
      'affiliations/' + org,
      { org, enterprise: 'corp', requester: user, id: user, active: 'false' },
      () => db.runTransaction((tx) => groups(db, tx).link(org)),
    ],
    [
      'repositories/' + owner + ':demo',
      { owner, name: 'demo', description: '', repositoryId: user, internal: '' },
      () => db.runTransaction((tx) => catalog(db, tx).load(owner, 'demo')),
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
        db.runTransaction((tx) => operationsStore(db, tx)(org).resources.budget(budgetId(user))),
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
