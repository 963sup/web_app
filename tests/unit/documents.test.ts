import { describe, expect, it } from 'vitest'
import {
  createOrganizationDocument,
  updateOrganizationDocument,
} from '../../src/modules/documents/application/documents-document.commands'
import {
  listDocumentRevisions,
  listOrganizationDocuments,
  viewDocumentRevision,
  viewOrganizationDocument,
} from '../../src/modules/documents/application/documents-document.queries'
import {
  restoreDocument,
  restoreDocumentRevision,
  revisionKey,
} from '../../src/modules/documents/domain/documents-document.aggregates'
import type {
  Document,
  DocumentRevision,
} from '../../src/modules/documents/domain/documents-document.aggregates'
import type { DocumentStore } from '../../src/modules/documents/ports/documents-document.ports'
import type { OrganizationAccess } from '../../src/modules/organization/ports/organization-access.ports'

function createFixture() {
  const docs = new Map<string, Document>()
  const revisions = new Map<string, DocumentRevision>()
  const roles = new Map<string, 'owner' | 'member'>([
    ['acme:owner-1', 'owner'],
    ['acme:owner-2', 'owner'],
    ['acme:member-1', 'member'],
    ['other:other-owner', 'owner'],
  ])
  const store: DocumentStore = {
    load: (id) => Promise.resolve(docs.get(id) ?? null),
    listByOrganization: (org) =>
      Promise.resolve([...docs.values()].filter((d) => d.organizationId === org)),
    createDocument: (doc) => {
      if (docs.has(doc.id)) throw Error('Already exists')
      docs.set(doc.id, doc)
    },
    saveDocument: (doc) => {
      docs.set(doc.id, doc)
    },
    loadRevision: (documentId, version) =>
      Promise.resolve(revisions.get(revisionKey(documentId, version)) ?? null),
    listRevisions: (documentId) =>
      Promise.resolve([...revisions.values()].filter((r) => r.documentId === documentId)),
    createRevision: (rev) => {
      const key = revisionKey(rev.documentId, rev.version)
      if (revisions.has(key)) throw Error('Revision already exists')
      revisions.set(key, rev)
    },
  }
  const access: OrganizationAccess = {
    scope: (org) => org.trim().toLowerCase(),
    role: (org, user) => Promise.resolve(roles.get(org + ':' + user) ?? null),
    membership: (org, user) => Promise.resolve(roles.has(org + ':' + user) ? 'rev-1' : null),
    organizations: () => Promise.resolve([]),
    teams: () => Promise.resolve([]),
    team: () => Promise.resolve(null),
  }
  return { docs, revisions, roles, store, access }
}

describe('documents bounded context', () => {
  it('atomically creates v1, appends immutable revisions, and snapshots title and content', async () => {
    const f = createFixture()
    const created = await createOrganizationDocument(
      f.store,
      f.access,
      'owner-1',
      { id: 'doc-1', org: 'ACME', title: '  On-call Policy  ', content: '# v1\nInitial rules' },
      100,
    )
    expect(created.document).toMatchObject({
      id: 'doc-1',
      organizationId: 'acme',
      title: 'On-call Policy',
      currentVersion: 1,
      createdByAccountId: 'owner-1',
      createdAt: 100,
      updatedByAccountId: 'owner-1',
      updatedAt: 100,
    })
    expect(created.revision).toMatchObject({
      documentId: 'doc-1',
      organizationId: 'acme',
      version: 1,
      title: 'On-call Policy',
      content: '# v1\nInitial rules',
      authorAccountId: 'owner-1',
      createdAt: 100,
    })

    const updated = await updateOrganizationDocument(
      f.store,
      f.access,
      'owner-2',
      {
        org: 'acme',
        documentId: 'doc-1',
        expectedVersion: 1,
        title: 'On-call Policy v2',
        content: '# v2\nUpdated rules',
      },
      200,
    )
    expect(updated.kind).toBe('updated')
    if (updated.kind === 'updated') {
      expect(updated.document.currentVersion).toBe(2)
      expect(updated.document.title).toBe('On-call Policy v2')
      expect(updated.document.updatedByAccountId).toBe('owner-2')
      expect(updated.document.createdByAccountId).toBe('owner-1')
    }

    const v1 = await viewDocumentRevision(f.store, f.access, 'member-1', 'acme', 'doc-1', 1)
    expect(v1.canEdit).toBe(false)
    expect(v1.revision.title).toBe('On-call Policy')
    expect(v1.revision.content).toBe('# v1\nInitial rules')

    const history = await listDocumentRevisions(f.store, f.access, 'member-1', 'acme', 'doc-1')
    expect(history.revisions.map((r) => r.version)).toEqual([2, 1])

    const list = await listOrganizationDocuments(f.store, f.access, 'member-1', 'acme')
    expect(list.canEdit).toBe(false)
    expect(list.documents).toHaveLength(1)
  })

  it('returns structured conflict without mutating state when expectedVersion is stale', async () => {
    const f = createFixture()
    await createOrganizationDocument(
      f.store,
      f.access,
      'owner-1',
      { id: 'doc-1', org: 'acme', title: 'Handbook', content: 'v1' },
      100,
    )
    await updateOrganizationDocument(
      f.store,
      f.access,
      'owner-2',
      { org: 'acme', documentId: 'doc-1', expectedVersion: 1, title: 'Handbook', content: 'v2' },
      200,
    )

    const conflict = await updateOrganizationDocument(
      f.store,
      f.access,
      'owner-1',
      {
        org: 'acme',
        documentId: 'doc-1',
        expectedVersion: 1,
        title: 'Conflicting title',
        content: 'should not overwrite',
      },
      300,
    )
    expect(conflict).toEqual({ kind: 'conflict', currentVersion: 2 })
    expect(f.docs.get('doc-1')?.currentVersion).toBe(2)
    expect(f.docs.get('doc-1')?.title).toBe('Handbook')
    expect(f.revisions.size).toBe(2)
    expect(f.revisions.get('doc-1_2')?.content).toBe('v2')
  })

  it('rejects duplicate revisions and enforces owner-write / member-read / org isolation', async () => {
    const f = createFixture()
    await expect(
      createOrganizationDocument(
        f.store,
        f.access,
        'member-1',
        { id: 'doc-denied', org: 'acme', title: 'Denied', content: '' },
        100,
      ),
    ).rejects.toThrow('Denied')

    await createOrganizationDocument(
      f.store,
      f.access,
      'owner-1',
      { id: 'doc-1', org: 'acme', title: 'Secrets', content: 'internal' },
      100,
    )

    // Non-owner cannot update
    await expect(
      updateOrganizationDocument(
        f.store,
        f.access,
        'member-1',
        { org: 'acme', documentId: 'doc-1', expectedVersion: 1, title: 'Hack', content: 'bad' },
        200,
      ),
    ).rejects.toThrow('Denied')

    // Cross-organization read, history, and update are rejected
    await expect(
      viewOrganizationDocument(f.store, f.access, 'other-owner', 'other', 'doc-1'),
    ).rejects.toThrow('Denied')
    await expect(
      listDocumentRevisions(f.store, f.access, 'other-owner', 'other', 'doc-1'),
    ).rejects.toThrow('Denied')
    await expect(
      viewDocumentRevision(f.store, f.access, 'other-owner', 'other', 'doc-1', 1),
    ).rejects.toThrow('Denied')
    await expect(
      updateOrganizationDocument(
        f.store,
        f.access,
        'other-owner',
        { org: 'other', documentId: 'doc-1', expectedVersion: 1, title: 'Cross', content: 'bad' },
        200,
      ),
    ).rejects.toThrow('Denied')

    // Removing membership blocks historical revision access immediately
    f.roles.delete('acme:member-1')
    await expect(
      viewDocumentRevision(f.store, f.access, 'member-1', 'acme', 'doc-1', 1),
    ).rejects.toThrow('Denied')
    await expect(listOrganizationDocuments(f.store, f.access, 'member-1', 'acme')).rejects.toThrow(
      'Denied',
    )

    // Pre-existing next revision fails closed without overwriting
    f.revisions.set('doc-1_2', {
      documentId: 'doc-1',
      organizationId: 'acme',
      version: 2,
      title: 'Existing',
      content: 'locked',
      authorAccountId: 'owner-2',
      createdAt: 150,
    })
    await expect(
      updateOrganizationDocument(
        f.store,
        f.access,
        'owner-1',
        { org: 'acme', documentId: 'doc-1', expectedVersion: 1, title: 'Next', content: 'x' },
        200,
      ),
    ).rejects.toThrow('Document revision already exists')
    expect(f.docs.get('doc-1')?.currentVersion).toBe(1)
  })

  it('fails closed on corrupted snapshots and missing current revisions', async () => {
    expect(() =>
      restoreDocument('doc-1', {
        id: 'wrong-id',
        organizationId: 'acme',
        title: 'Title',
        currentVersion: 1,
        createdByAccountId: 'a',
        createdAt: 1,
        updatedByAccountId: 'a',
        updatedAt: 1,
      }),
    ).toThrow('Invalid document snapshot')

    expect(() =>
      restoreDocumentRevision('doc-1_2', {
        documentId: 'doc-1',
        organizationId: 'acme',
        version: 1,
        title: 'Title',
        content: 'body',
        authorAccountId: 'a',
        createdAt: 1,
      }),
    ).toThrow('Invalid document revision snapshot')

    const f = createFixture()
    f.docs.set('doc-broken', {
      id: 'doc-broken',
      organizationId: 'acme',
      title: 'Broken',
      currentVersion: 3,
      createdByAccountId: 'owner-1',
      createdAt: 10,
      updatedByAccountId: 'owner-1',
      updatedAt: 10,
    })
    await expect(
      viewOrganizationDocument(f.store, f.access, 'owner-1', 'acme', 'doc-broken'),
    ).rejects.toThrow('Missing current document revision')
  })
})
