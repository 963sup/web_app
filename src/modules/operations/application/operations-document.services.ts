import { createDocument, reviseDocument } from '../domain/operations-document.aggregates'
import type { Document } from '../domain/operations-document.aggregates'
import type { DocumentAuthorization, DocumentStore } from '../ports/operations-document.ports'

export function documentOperations(
  store: DocumentStore,
  actor: string,
  authorize: DocumentAuthorization,
) {
  function validateId(id: string) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw Error('Invalid document id')
  }
  async function permit(
    action: 'create' | 'read' | 'revise',
    id: string,
    scope: Document['scope'],
  ) {
    if (
      !actor.trim() ||
      !(await authorize({ action, documentId: id, scope, actorAccountId: actor }))
    )
      throw Error('Denied')
  }
  async function requireDocument(id: string, action: 'read' | 'revise') {
    validateId(id)
    const document = await store.load(id)
    if (!document) throw Error('Denied')
    await permit(action, id, document.scope)
    return document
  }
  return {
    async create(id: string, title: string, scope: Document['scope'], content: string, at: number) {
      validateId(id)
      const document = createDocument(id, title, scope, content, actor, at)
      await permit('create', id, scope)
      if (await store.load(id)) throw Error('Document exists')
      store.create(document)
      return document
    },
    async get(id: string) {
      return requireDocument(id, 'read')
    },
    async getRevision(id: string, version: number) {
      const document = await requireDocument(id, 'read')
      if (
        !Number.isSafeInteger(version) ||
        version < 1 ||
        version > document.currentRevision.version
      )
        throw Error('Invalid version')
      const revision = await store.revision(id, version)
      if (!revision) throw Error('Missing revision')
      return revision
    },
    async revise(id: string, expected: number, content: string, at: number) {
      const document = await requireDocument(id, 'revise')
      const next = reviseDocument(document, expected, content, actor, at)
      store.append(next)
      return next
    },
  }
}
