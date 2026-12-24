import type { Document } from '../domain/operations-document.aggregates'

export type DocumentStore = {
  load: (id: string) => Promise<Document | null>
  revision: (id: string, version: number) => Promise<Document['currentRevision'] | null>
  create: (document: Document) => void
  append: (document: Document) => void
}

export type DocumentAuthorization = (request: {
  action: 'create' | 'read' | 'revise'
  documentId: string
  scope: Document['scope']
  actorAccountId: string
}) => Promise<boolean>
