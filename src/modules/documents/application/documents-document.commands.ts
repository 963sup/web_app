import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { createDocument, reviseDocument } from '../domain/documents-document.aggregates'
import type { DocumentStore } from '../ports/documents-document.ports'

/**
 * Creates a new organization-scoped document and its immutable initial revision (`v1`)
 * inside the caller's transaction. Only organization owners may create documents.
 */
export async function createOrganizationDocument(
  store: DocumentStore,
  access: OrganizationAccess,
  actor: string,
  input: {
    id: string
    org: string
    title: string
    content: string
  },
  at: number,
) {
  const organizationId = access.scope(input.org)
  if ((await access.role(organizationId, actor)) !== 'owner') throw Error('Denied')
  if (await store.load(input.id)) throw Error('Document already exists')
  const created = createDocument({
    id: input.id,
    organizationId,
    title: input.title,
    content: input.content,
    authorAccountId: actor,
    at,
  })
  store.createDocument(created.document)
  store.createRevision(created.revision)
  return created
}

/**
 * Appends a new immutable revision snapshot and advances `currentVersion` when
 * `expectedVersion` matches. Returns a structured conflict result without writing
 * if another owner has already updated the document.
 */
export async function updateOrganizationDocument(
  store: DocumentStore,
  access: OrganizationAccess,
  actor: string,
  input: {
    org: string
    documentId: string
    expectedVersion: number
    title: string
    content: string
  },
  at: number,
) {
  const organizationId = access.scope(input.org)
  if ((await access.role(organizationId, actor)) !== 'owner') throw Error('Denied')
  const current = await store.load(input.documentId)
  if (!current) throw Error('Document not found')
  if (current.organizationId !== organizationId) throw Error('Denied')
  const outcome = reviseDocument(current, {
    expectedVersion: input.expectedVersion,
    title: input.title,
    content: input.content,
    authorAccountId: actor,
    at,
  })
  if (outcome.kind === 'conflict') return outcome
  if (await store.loadRevision(current.id, outcome.revision.version)) {
    throw Error('Document revision already exists')
  }
  store.createRevision(outcome.revision)
  store.saveDocument(outcome.document)
  return outcome
}
