import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot } from '../../../shared/primitives/snapshot'
import {
  restoreDocument,
  restoreDocumentRevision,
  revisionKey,
  validateDocumentId,
} from '../domain/documents-document.aggregates'
import type { DocumentStore } from '../ports/documents-document.ports'

/**
 * Sole Firestore persistence adapter for `documents` and `documentRevisions`.
 * Every read validates snapshots fail-closed; revisions are strictly create-only.
 */
export function documentStore(db: Database, tx: Transaction): DocumentStore {
  const documents = db.collection('documents')
  const revisions = db.collection('documentRevisions')

  return {
    async load(documentId) {
      const doc = await tx.get(documents.doc(validateDocumentId(documentId)))
      return readSnapshot(doc, restoreDocument) ?? null
    },
    async listByOrganization(organizationId) {
      const rows = await tx.get(documents.where('organizationId', '==', organizationId))
      return rows.docs.map((doc) => {
        const value = readSnapshot(doc, restoreDocument)
        if (!value) throw Error('Invalid document snapshot')
        return value
      })
    },
    createDocument(document) {
      tx.create(documents.doc(validateDocumentId(document.id)), document)
    },
    saveDocument(document) {
      tx.set(documents.doc(validateDocumentId(document.id)), document)
    },
    async loadRevision(documentId, version) {
      const doc = await tx.get(revisions.doc(revisionKey(documentId, version)))
      return readSnapshot(doc, restoreDocumentRevision) ?? null
    },
    async listRevisions(documentId) {
      const validId = validateDocumentId(documentId)
      const rows = await tx.get(revisions.where('documentId', '==', validId))
      return rows.docs.map((doc) => {
        const value = readSnapshot(doc, restoreDocumentRevision)
        if (!value) throw Error('Invalid document revision snapshot')
        return value
      })
    },
    createRevision(revision) {
      // Create-only write ensures historical revisions can never be overwritten.
      tx.create(revisions.doc(revisionKey(revision.documentId, revision.version)), revision)
    },
  }
}
