/**
 * Organization-scoped versioned document pointer and current metadata.
 */
export type Document = Readonly<{
  id: string
  organizationId: string
  title: string
  currentVersion: number
  createdByAccountId: string
  createdAt: number
  updatedByAccountId: string
  updatedAt: number
}>

/**
 * Immutable snapshot of a document's title and Markdown content at a version.
 */
export type DocumentRevision = Readonly<{
  documentId: string
  organizationId: string
  version: number
  title: string
  content: string
  authorAccountId: string
  createdAt: number
}>

const MAX_DOCUMENT_TITLE_LENGTH = 200
const MAX_DOCUMENT_CONTENT_LENGTH = 100_000

const idPattern = /^[A-Za-z0-9_-]{1,128}$/

export function validateDocumentId(id: string): string {
  if (!idPattern.test(id)) throw Error('Invalid document id')
  return id
}

export function validateRevisionVersion(version: number): number {
  if (!Number.isSafeInteger(version) || version < 1) throw Error('Invalid document version')
  return version
}

function normalizeDocumentTitle(raw: string): string {
  const title = raw.trim()
  if (!title || title.length > MAX_DOCUMENT_TITLE_LENGTH || title.includes('\0'))
    throw Error('Invalid document title')
  return title
}

function validateDocumentContent(raw: string): string {
  if (raw.length > MAX_DOCUMENT_CONTENT_LENGTH || raw.includes('\0'))
    throw Error('Invalid document content')
  return raw
}

function validateTimestamp(at: number): number {
  if (!Number.isSafeInteger(at) || at < 0) throw Error('Invalid document timestamp')
  return at
}

function validateAccountId(id: string): string {
  if (!id.trim() || id.length > 160 || id.includes('\0')) throw Error('Invalid author account id')
  return id
}

function validateOrganizationId(org: string): string {
  const normalized = org.trim()
  if (!normalized || normalized !== org || normalized.length > 160 || normalized.includes('/'))
    throw Error('Invalid document organization')
  return normalized
}

export function revisionKey(documentId: string, version: number): string {
  return validateDocumentId(documentId) + '_' + String(validateRevisionVersion(version))
}

export function createDocument(input: {
  id: string
  organizationId: string
  title: string
  content: string
  authorAccountId: string
  at: number
}): { document: Document; revision: DocumentRevision } {
  const id = validateDocumentId(input.id)
  const organizationId = validateOrganizationId(input.organizationId)
  const title = normalizeDocumentTitle(input.title)
  const content = validateDocumentContent(input.content)
  const authorAccountId = validateAccountId(input.authorAccountId)
  const at = validateTimestamp(input.at)
  const document: Document = Object.freeze({
    id,
    organizationId,
    title,
    currentVersion: 1,
    createdByAccountId: authorAccountId,
    createdAt: at,
    updatedByAccountId: authorAccountId,
    updatedAt: at,
  })
  const revision: DocumentRevision = Object.freeze({
    documentId: id,
    organizationId,
    version: 1,
    title,
    content,
    authorAccountId,
    createdAt: at,
  })
  return { document, revision }
}

export function reviseDocument(
  current: Document,
  input: {
    expectedVersion: number
    title: string
    content: string
    authorAccountId: string
    at: number
  },
):
  | { kind: 'conflict'; currentVersion: number }
  | { kind: 'updated'; document: Document; revision: DocumentRevision } {
  const expectedVersion = validateRevisionVersion(input.expectedVersion)
  if (current.currentVersion !== expectedVersion) {
    return { kind: 'conflict', currentVersion: current.currentVersion }
  }
  const title = normalizeDocumentTitle(input.title)
  const content = validateDocumentContent(input.content)
  const authorAccountId = validateAccountId(input.authorAccountId)
  const at = validateTimestamp(input.at)
  if (at < current.updatedAt) throw Error('Invalid document timestamp')
  const nextVersion = validateRevisionVersion(current.currentVersion + 1)
  const document: Document = Object.freeze({
    ...current,
    title,
    currentVersion: nextVersion,
    updatedByAccountId: authorAccountId,
    updatedAt: at,
  })
  const revision: DocumentRevision = Object.freeze({
    documentId: current.id,
    organizationId: current.organizationId,
    version: nextVersion,
    title,
    content,
    authorAccountId,
    createdAt: at,
  })
  return { kind: 'updated', document, revision }
}

export function restoreDocument(id: string, fields: Record<string, unknown>): Document {
  if (
    typeof fields.id !== 'string' ||
    fields.id !== id ||
    typeof fields.organizationId !== 'string' ||
    typeof fields.title !== 'string' ||
    typeof fields.currentVersion !== 'number' ||
    typeof fields.createdByAccountId !== 'string' ||
    typeof fields.createdAt !== 'number' ||
    typeof fields.updatedByAccountId !== 'string' ||
    typeof fields.updatedAt !== 'number'
  )
    throw Error('Invalid document snapshot')
  const validId = validateDocumentId(fields.id)
  const organizationId = validateOrganizationId(fields.organizationId)
  const title = normalizeDocumentTitle(fields.title)
  const currentVersion = validateRevisionVersion(fields.currentVersion)
  const createdByAccountId = validateAccountId(fields.createdByAccountId)
  const createdAt = validateTimestamp(fields.createdAt)
  const updatedByAccountId = validateAccountId(fields.updatedByAccountId)
  const updatedAt = validateTimestamp(fields.updatedAt)
  if (updatedAt < createdAt) throw Error('Invalid document snapshot')
  return Object.freeze({
    id: validId,
    organizationId,
    title,
    currentVersion,
    createdByAccountId,
    createdAt,
    updatedByAccountId,
    updatedAt,
  })
}

export function restoreDocumentRevision(
  key: string,
  fields: Record<string, unknown>,
): DocumentRevision {
  if (
    typeof fields.documentId !== 'string' ||
    typeof fields.organizationId !== 'string' ||
    typeof fields.version !== 'number' ||
    typeof fields.title !== 'string' ||
    typeof fields.content !== 'string' ||
    typeof fields.authorAccountId !== 'string' ||
    typeof fields.createdAt !== 'number'
  )
    throw Error('Invalid document revision snapshot')
  const documentId = validateDocumentId(fields.documentId)
  const organizationId = validateOrganizationId(fields.organizationId)
  const version = validateRevisionVersion(fields.version)
  if (revisionKey(documentId, version) !== key) throw Error('Invalid document revision snapshot')
  return Object.freeze({
    documentId,
    organizationId,
    version,
    title: normalizeDocumentTitle(fields.title),
    content: validateDocumentContent(fields.content),
    authorAccountId: validateAccountId(fields.authorAccountId),
    createdAt: validateTimestamp(fields.createdAt),
  })
}
