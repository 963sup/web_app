import { expect, test } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { withDocumentOperations } from '../../src/modules/operations/infrastructure/operations-document.di'
import type { documentOperations } from '../../src/modules/operations/application/operations-document.services'
import type { DocumentAuthorization } from '../../src/modules/operations/ports/operations-document.ports'

test('document revisions are immutable and concurrent stale writes are rejected', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^(localhost|127[.]0[.]0[.]1):18080$/)
  const db = connectFirebase('demo-web-app').firestore
  const id = crypto.randomUUID()
  const actor = crypto.randomUUID()
  const scope = { kind: 'organization', id: 'test-org' } as const
  const allow: DocumentAuthorization = (request) =>
    Promise.resolve(request.actorAccountId === actor && request.scope.id === scope.id)
  const deny: DocumentAuthorization = () => Promise.resolve(false)
  const run = <T>(fn: (ops: ReturnType<typeof documentOperations>) => Promise<T>, auth = allow) =>
    withDocumentOperations(actor, () => auth, fn)
  try {
    await expect(run((ops) => ops.create(id, 'Title', scope, 'first', 1), deny)).rejects.toThrow(
      'Denied',
    )
    await run((ops) => ops.create(id, 'Title', scope, 'first', 1))
    await expect(run((ops) => ops.create(id, 'Title', scope, 'duplicate', 1))).rejects.toThrow(
      'Document exists',
    )
    await expect(run((ops) => ops.get(id), deny)).rejects.toThrow('Denied')
    await expect(run((ops) => ops.getRevision(id, 1), deny)).rejects.toThrow('Denied')
    await expect(run((ops) => ops.revise(id, 1, 'denied', 2), deny)).rejects.toThrow('Denied')
    const race = await Promise.allSettled([
      run((ops) => ops.revise(id, 1, 'second A', 2)),
      run((ops) => ops.revise(id, 1, 'second B', 2)),
    ])
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await run((ops) => ops.get(id))).currentRevision.version).toBe(2)
    expect(await run((ops) => ops.getRevision(id, 1))).toEqual({
      documentId: id,
      version: 1,
      content: 'first',
      authorAccountId: actor,
      createdAt: 1,
    })
    await expect(run((ops) => ops.revise(id, 1, 'stale', 3))).rejects.toThrow()
    expect(
      (await db.collection('operationsDocumentRevisions').where('documentId', '==', id).get()).size,
    ).toBe(2)
  } finally {
    const rows = await db
      .collection('operationsDocumentRevisions')
      .where('documentId', '==', id)
      .get()
    await Promise.all(rows.docs.map((row) => row.ref.delete()))
    await db.collection('operationsDocuments').doc(id).delete()
  }
}, 60000)
