import { content, nextVersion } from '../domain/operations-document.aggregates'
import { documentId, label } from '../domain/operations-resource.value-objects'
import type { Resources } from '../ports/outbound/resources.port'
import type { ResourceCommand } from '../ports/inbound/resources.port'

export async function document(
  store: Pick<Resources, 'document' | 'saveDocument' | 'revision' | 'publish'>,
  input: ResourceCommand,
  actor: string,
  now: number,
  repositoryId: string,
) {
  const { action } = input
  const d =
    action === 'document'
      ? {
          id: documentId(crypto.randomUUID()),
          repositoryId,
          name: label(input.name),
          version: 0,
          archived: false,
        }
      : await store.document(documentId(input.id!))
  if (!d || !repositoryId || d.repositoryId !== repositoryId) throw Error('Denied')
  if (action === 'version') {
    const n = input.version ?? d.version
    if (!Number.isSafeInteger(n) || n < 1 || n > d.version) throw Error('Unknown version')
    const r = await store.revision(d.id, n)
    if (!r) throw Error('Missing revision')
    return { id: d.id, name: d.name, version: n, body: r.body, archived: d.archived }
  }
  if (action === 'archive') store.saveDocument({ ...d, archived: true })
  else {
    const version = nextVersion(d.version, action === 'document' ? 0 : input.version!, d.archived)
    store.publish({
      id: d.id + ':' + version,
      document: d.id,
      version,
      body: content(input.body),
      actor,
      at: now,
    })
    store.saveDocument({ ...d, version })
  }
  return { id: d.id }
}
