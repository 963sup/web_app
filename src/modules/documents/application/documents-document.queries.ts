import { organizationAuthority } from '../../authorization/policy'
import type { MembershipReader } from '../../membership/contracts'
import { validateRevisionVersion } from '../domain/documents-document.aggregates'
import type { DocumentStore } from '../ports/documents-document.ports'

async function requireReadAuthority(access: MembershipReader, rawOrg: string, actor: string) {
  const organizationId = access.scope(rawOrg)
  const { canRead, canAdmin } = await organizationAuthority(access, organizationId, actor)
  if (!canRead) throw Error('Denied')
  return { organizationId, canEdit: canAdmin }
}

async function loadDocument(store: DocumentStore, organizationId: string, documentId: string) {
  const document = await store.load(documentId)
  if (!document) throw Error('Document not found')
  if (document.organizationId !== organizationId) throw Error('Denied')
  return document
}

/**
 * Lists all documents owned by an organization, ordered by most recently updated.
 */
export async function listOrganizationDocuments(
  store: DocumentStore,
  access: MembershipReader,
  actor: string,
  rawOrg: string,
) {
  const { organizationId, canEdit } = await requireReadAuthority(access, rawOrg, actor)
  const documents = [...(await store.listByOrganization(organizationId))].sort(
    (a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title),
  )
  return { canEdit, documents }
}

/**
 * Loads an organization document and its current revision snapshot after verifying
 * active organization membership and strict organization isolation.
 */
export async function viewOrganizationDocument(
  store: DocumentStore,
  access: MembershipReader,
  actor: string,
  rawOrg: string,
  documentId: string,
) {
  const { organizationId, canEdit } = await requireReadAuthority(access, rawOrg, actor)
  const document = await loadDocument(store, organizationId, documentId)
  const revision = await store.loadRevision(document.id, document.currentVersion)
  if (!revision || revision.organizationId !== organizationId) {
    throw Error('Missing current document revision')
  }
  return { canEdit, document, revision }
}

/**
 * Lists immutable revision metadata for a document in descending version order.
 */
export async function listDocumentRevisions(
  store: DocumentStore,
  access: MembershipReader,
  actor: string,
  rawOrg: string,
  documentId: string,
) {
  const { organizationId, canEdit } = await requireReadAuthority(access, rawOrg, actor)
  const document = await loadDocument(store, organizationId, documentId)
  const revisions = (await store.listRevisions(document.id))
    .map((rev) => {
      if (rev.organizationId !== organizationId || rev.documentId !== document.id) {
        throw Error('Invalid document revision snapshot')
      }
      return rev
    })
    .sort((a, b) => b.version - a.version)
  return { canEdit, document, revisions }
}

/**
 * Loads a specific immutable historical revision after rechecking current
 * organization read authorization so history queries cannot bypass access control.
 */
export async function viewDocumentRevision(
  store: DocumentStore,
  access: MembershipReader,
  actor: string,
  rawOrg: string,
  documentId: string,
  version: number,
) {
  const { organizationId, canEdit } = await requireReadAuthority(access, rawOrg, actor)
  const validVersion = validateRevisionVersion(version)
  const document = await loadDocument(store, organizationId, documentId)
  const revision = await store.loadRevision(document.id, validVersion)
  if (!revision) throw Error('Document revision not found')
  if (revision.organizationId !== organizationId || revision.documentId !== document.id) {
    throw Error('Denied')
  }
  return { canEdit, document, revision }
}
