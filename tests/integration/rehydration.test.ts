import { membershipStore } from '../../src/modules/membership/server'
import { enterpriseTeams, teamDirectory } from '../../src/modules/team/server'
import { accounts } from '../../src/modules/identity/adapters/identity-account.outbound'
import { registry } from '../../src/modules/organization/adapters/organization-organization.outbound'
import { groups } from '../../src/modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../src/modules/collaboration/adapters/collaboration-catalog.outbound'
import { accountId } from '../../src/modules/identity/domain/identity-account-id.value-objects'
import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'

test('malformed snapshots are rejected before use in four contexts', async () => {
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
      { org, userId: crypto.randomUUID(), role: 'owner', revision: crypto.randomUUID() },
      () =>
        db.runTransaction((tx) =>
          registry(db, tx, teamDirectory(db, tx), membershipStore(db, tx)).member(org, user),
        ),
    ],
    [
      'memberships/' + org + '_' + user,
      { org, userId: user, role: 'owner' },
      () =>
        db.runTransaction((tx) =>
          registry(db, tx, teamDirectory(db, tx), membershipStore(db, tx)).member(org, user),
        ),
    ],
    [
      'affiliations/' + org,
      { org, enterprise: 'corp', requester: user, id: user, active: 'false' },
      () => db.runTransaction((tx) => groups(db, tx, enterpriseTeams(db, tx)).link(org)),
    ],
    [
      'repositories/' + owner + ':demo',
      { owner, name: 'demo', description: '', repositoryId: user, internal: '' },
      () => db.runTransaction((tx) => catalog(db, tx).load(owner, 'demo')),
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

test('transaction membership reads are scoped by organization and invalidated on removal', async () => {
  const db = connectFirebase('demo-web-app').firestore
  const userId = crypto.randomUUID(),
    org = 'org' + userId.slice(0, 8)
  await db.runTransaction(async (tx) => {
    const store = membershipStore(db, tx)
    const read = store.member(org, userId)
    expect(store.member(org, userId)).toBe(read)
    expect(await store.member(org + 'b', userId)).toBeUndefined()
    expect(await read).toBeUndefined()
    store.join({ org, userId, role: 'owner', revision: crypto.randomUUID() })
    expect((await store.member(org, userId))?.role).toBe('owner')
    expect(await store.member(org + 'b', userId)).toBeUndefined()
    store.remove(org, userId)
    expect(await store.member(org, userId)).toBeUndefined()
  })
})
