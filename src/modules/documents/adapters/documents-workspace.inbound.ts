import type { Requests } from '../../../shared/primitives/schema'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import type { documentsApi } from '../application/documents-api.dtos'
import {
  createOrganizationDocument,
  updateOrganizationDocument,
} from '../application/documents-document.commands'
import {
  listDocumentRevisions,
  listOrganizationDocuments,
  viewDocumentRevision,
  viewOrganizationDocument,
} from '../application/documents-document.queries'
import type { DocumentStore } from '../ports/documents-document.ports'

type DocumentsWorkspaceInput = Requests<typeof documentsApi>
type DocumentRecord = NonNullable<Awaited<ReturnType<DocumentStore['load']>>>
type RevisionRecord = NonNullable<Awaited<ReturnType<DocumentStore['loadRevision']>>>

export async function handleDocumentsWorkspace(
  deps: {
    store: DocumentStore
    access: OrganizationAccess
    directory: UserDirectoryPort
    writeAudit: (
      action: 'document.create' | 'document.update',
      organizationId: string,
      documentId: string,
      version: number,
    ) => void
  },
  actor: string,
  input: DocumentsWorkspaceInput,
  now: number,
) {
  const { store, access, directory, writeAudit } = deps
  const labels = new Map<string, string>()
  async function labelFor(accountId: string) {
    const cached = labels.get(accountId)
    if (cached) return cached
    const resolved = await directory.displayUser(accountId)
    labels.set(accountId, resolved)
    return resolved
  }
  async function formatDocument(document: DocumentRecord) {
    return {
      id: document.id,
      organizationId: document.organizationId,
      title: document.title,
      currentVersion: document.currentVersion,
      createdByLabel: await labelFor(document.createdByAccountId),
      createdAt: document.createdAt,
      updatedByLabel: await labelFor(document.updatedByAccountId),
      updatedAt: document.updatedAt,
    }
  }
  async function formatRevision(revision: RevisionRecord) {
    return {
      documentId: revision.documentId,
      organizationId: revision.organizationId,
      version: revision.version,
      title: revision.title,
      content: revision.content,
      authorLabel: await labelFor(revision.authorAccountId),
      createdAt: revision.createdAt,
    }
  }

  switch (input.action) {
    case 'list': {
      const result = await listOrganizationDocuments(store, access, actor, input.org)
      return {
        canEdit: result.canEdit,
        documents: await Promise.all(result.documents.map(formatDocument)),
      }
    }
    case 'view': {
      const result = await viewOrganizationDocument(
        store,
        access,
        actor,
        input.org,
        input.documentId,
      )
      return {
        canEdit: result.canEdit,
        document: await formatDocument(result.document),
        revision: await formatRevision(result.revision),
      }
    }
    case 'revisions': {
      const result = await listDocumentRevisions(store, access, actor, input.org, input.documentId)
      return {
        canEdit: result.canEdit,
        document: await formatDocument(result.document),
        revisions: await Promise.all(
          result.revisions.map(async (rev) => ({
            documentId: rev.documentId,
            version: rev.version,
            title: rev.title,
            authorLabel: await labelFor(rev.authorAccountId),
            createdAt: rev.createdAt,
          })),
        ),
      }
    }
    case 'revision': {
      const result = await viewDocumentRevision(
        store,
        access,
        actor,
        input.org,
        input.documentId,
        input.version,
      )
      return {
        canEdit: result.canEdit,
        document: await formatDocument(result.document),
        revision: await formatRevision(result.revision),
      }
    }
    case 'create': {
      const created = await createOrganizationDocument(
        store,
        access,
        actor,
        {
          id: crypto.randomUUID(),
          org: input.org,
          title: input.title,
          content: input.content,
        },
        now,
      )
      writeAudit(
        'document.create',
        created.document.organizationId,
        created.document.id,
        created.document.currentVersion,
      )
      return {
        document: await formatDocument(created.document),
        revision: await formatRevision(created.revision),
      }
    }
    case 'update': {
      const outcome = await updateOrganizationDocument(
        store,
        access,
        actor,
        {
          org: input.org,
          documentId: input.documentId,
          expectedVersion: input.expectedVersion,
          title: input.title,
          content: input.content,
        },
        now,
      )
      if (outcome.kind === 'conflict') return outcome
      writeAudit(
        'document.update',
        outcome.document.organizationId,
        outcome.document.id,
        outcome.document.currentVersion,
      )
      return {
        kind: 'updated' as const,
        document: await formatDocument(outcome.document),
        revision: await formatRevision(outcome.revision),
      }
    }
  }
}
