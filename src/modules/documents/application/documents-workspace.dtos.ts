import type { Value } from '../../../shared/primitives/schema'
import { either, flag, list, numeric, one, shape, text } from '../../../shared/primitives/schema'

const readDocumentSummary = shape({
  id: text,
  organizationId: text,
  title: text,
  currentVersion: numeric,
  createdByLabel: text,
  createdAt: numeric,
  updatedByLabel: text,
  updatedAt: numeric,
})

const readDocumentRevisionSummary = shape({
  documentId: text,
  version: numeric,
  title: text,
  authorLabel: text,
  createdAt: numeric,
})

const readDocumentRevisionDetail = shape({
  documentId: text,
  organizationId: text,
  version: numeric,
  title: text,
  content: text,
  authorLabel: text,
  createdAt: numeric,
})

export const readDocumentListView = shape({
  canEdit: flag,
  documents: list(readDocumentSummary),
})

export const readDocumentDetailView = shape({
  canEdit: flag,
  document: readDocumentSummary,
  revision: readDocumentRevisionDetail,
})

export const readDocumentRevisionsView = shape({
  canEdit: flag,
  document: readDocumentSummary,
  revisions: list(readDocumentRevisionSummary),
})

export const readDocumentCreateResult = shape({
  document: readDocumentSummary,
  revision: readDocumentRevisionDetail,
})

export const readDocumentUpdateResult = either(
  shape({
    kind: one('updated'),
    document: readDocumentSummary,
    revision: readDocumentRevisionDetail,
  }),
  shape({
    kind: one('conflict'),
    currentVersion: numeric,
  }),
)

export type DocumentSummaryDto = Value<typeof readDocumentSummary>
export type DocumentListViewDto = Value<typeof readDocumentListView>
export type DocumentDetailViewDto = Value<typeof readDocumentDetailView>
export type DocumentRevisionsViewDto = Value<typeof readDocumentRevisionsView>
export type DocumentUpdateResultDto = Value<typeof readDocumentUpdateResult>
