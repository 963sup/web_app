import { endpoint, numeric, text } from '../../../shared/primitives/schema'
import {
  readDocumentCreateResult,
  readDocumentDetailView,
  readDocumentListView,
  readDocumentRevisionsView,
  readDocumentUpdateResult,
} from './documents-workspace.dtos'

const org = { org: text }
const doc = { ...org, documentId: text }

export const documentsApi = {
  documents: {
    list: endpoint(org, readDocumentListView),
    view: endpoint(doc, readDocumentDetailView),
    revisions: endpoint(doc, readDocumentRevisionsView),
    revision: endpoint({ ...doc, version: numeric }, readDocumentDetailView),
    create: endpoint({ ...org, title: text, content: text }, readDocumentCreateResult),
    update: endpoint(
      { ...doc, expectedVersion: numeric, title: text, content: text },
      readDocumentUpdateResult,
    ),
  },
}
