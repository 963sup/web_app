import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Document } from '../domain/operations-document.aggregates'
import type { DocumentStore } from '../ports/operations-document.ports'

export function documents(db: Database, tx: Transaction): DocumentStore {
  const records = db.collection('operationsDocuments')
  const revisions = db.collection('operationsDocumentRevisions')
  const revisionRef = (id: string, version: number) => revisions.doc(id + ':' + version)
  async function loadRevision(id: string, version: number) {
    const row = (await tx.get(revisionRef(id, version))).data()
    if (!row) return null
    if (
      row.documentId !== id ||
      row.version !== version ||
      !Number.isSafeInteger(version) ||
      version < 1 ||
      typeof row.content !== 'string' ||
      !row.content.trim() ||
      typeof row.authorAccountId !== 'string' ||
      !row.authorAccountId.trim() ||
      !Number.isSafeInteger(row.createdAt) ||
      row.createdAt < 0
    )
      throw Error('Invalid revision snapshot')
    return {
      documentId: id,
      version,
      content: row.content,
      authorAccountId: row.authorAccountId,
      createdAt: row.createdAt as number,
    }
  }
  function header(document: Document) {
    return {
      id: document.id,
      title: document.title,
      scope: document.scope,
      archived: document.archived,
      currentVersion: document.currentRevision.version,
    }
  }
  return {
    async load(id) {
      const row = (await tx.get(records.doc(id))).data()
      if (!row) return null
      if (
        row.id !== id ||
        typeof row.title !== 'string' ||
        !row.title.trim() ||
        typeof row.archived !== 'boolean' ||
        !row.scope ||
        !['organization', 'repository'].includes(row.scope.kind) ||
        typeof row.scope.id !== 'string' ||
        !row.scope.id.trim() ||
        !Number.isSafeInteger(row.currentVersion) ||
        row.currentVersion < 1
      )
        throw Error('Invalid document snapshot')
      const currentRevision = await loadRevision(id, row.currentVersion)
      if (!currentRevision) throw Error('Missing current revision')
      return {
        id,
        title: row.title,
        scope: { kind: row.scope.kind, id: row.scope.id },
        archived: row.archived,
        currentRevision,
      }
    },
    revision: loadRevision,
    create(document) {
      tx.create(records.doc(document.id), header(document))
      tx.create(
        revisionRef(document.id, document.currentRevision.version),
        document.currentRevision,
      )
    },
    append(document) {
      tx.create(
        revisionRef(document.id, document.currentRevision.version),
        document.currentRevision,
      )
      tx.set(records.doc(document.id), header(document))
    },
  }
}
