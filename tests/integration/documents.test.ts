import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { documentStore } from '../../src/modules/documents/adapters/documents-document.outbound'
import {
  createOrganizationDocument,
  updateOrganizationDocument,
} from '../../src/modules/documents/application/documents-document.commands'
import {
  listDocumentRevisions,
  viewDocumentRevision,
} from '../../src/modules/documents/application/documents-document.queries'
import { revisionKey } from '../../src/modules/documents/domain/documents-document.aggregates'
import type { OrganizationAccess } from '../../src/modules/organization/ports/organization-access.ports'

test('documents create atomically and concurrent updates serialize without losing history', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^(localhost|127[.]0[.]0[.]1):18080$/)
  const db = connectFirebase('demo-web-app').firestore
  const id = crypto.randomUUID()
  const org = 'doc-org-' + id.slice(0, 8)
  const otherOrg = 'doc-other-' + id.slice(0, 8)
  const access: OrganizationAccess = {
    scope: (value) => value.trim().toLowerCase(),
    role: (scope, user) => {
      if (scope === org && (user === 'owner-1' || user === 'owner-2'))
        return Promise.resolve('owner')
      if (scope === org && user === 'member-1') return Promise.resolve('member')
      if (scope === otherOrg && user === 'other-owner') return Promise.resolve('owner')
      return Promise.resolve(null)
    },
    membership: () => Promise.resolve('rev-1'),
    organizations: () => Promise.resolve([]),
    teams: () => Promise.resolve([]),
    team: () => Promise.resolve(null),
  }

  try {
    await db.runTransaction(async (tx) => {
      await createOrganizationDocument(
        documentStore(db, tx),
        access,
        'owner-1',
        { id, org, title: 'Policy v1', content: '# Initial' },
        100,
      )
    })

    const race = await Promise.all([
      db.runTransaction(async (tx) =>
        updateOrganizationDocument(
          documentStore(db, tx),
          access,
          'owner-1',
          { org, documentId: id, expectedVersion: 1, title: 'Policy A', content: '# A' },
          200,
        ),
      ),
      db.runTransaction(async (tx) =>
        updateOrganizationDocument(
          documentStore(db, tx),
          access,
          'owner-2',
          { org, documentId: id, expectedVersion: 1, title: 'Policy B', content: '# B' },
          201,
        ),
      ),
    ])

    expect(race.filter((r) => r.kind === 'updated')).toHaveLength(1)
    expect(race.filter((r) => r.kind === 'conflict')).toHaveLength(1)

    await db.runTransaction(async (tx) => {
      const store = documentStore(db, tx)
      const history = await listDocumentRevisions(store, access, 'member-1', org, id)
      expect(history.revisions.map((r) => r.version)).toEqual([2, 1])
      const v1 = await viewDocumentRevision(store, access, 'member-1', org, id, 1)
      expect(v1.revision.content).toBe('# Initial')
      await expect(
        viewDocumentRevision(store, access, 'other-owner', otherOrg, id, 1),
      ).rejects.toThrow('Denied')
    })
  } finally {
    await db.collection('documents').doc(id).delete()
    await db.collection('documentRevisions').doc(revisionKey(id, 1)).delete()
    await db.collection('documentRevisions').doc(revisionKey(id, 2)).delete()
  }
}, 60000)
