import type { Document, DocumentRevision } from '../domain/documents-document.aggregates'

export type DocumentStore = {
  load: (documentId: string) => Promise<Document | null>
  listByOrganization: (organizationId: string) => Promise<ReadonlyArray<Document>>
  createDocument: (document: Document) => void
  saveDocument: (document: Document) => void
  loadRevision: (documentId: string, version: number) => Promise<DocumentRevision | null>
  listRevisions: (documentId: string) => Promise<ReadonlyArray<DocumentRevision>>
  createRevision: (revision: DocumentRevision) => void
}
