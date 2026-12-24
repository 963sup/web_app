type DocumentRevision = Readonly<{
  documentId: string
  version: number
  content: string
  authorAccountId: string
  createdAt: number
}>
export type Document = Readonly<{
  id: string
  title: string
  scope: Readonly<{ kind: 'organization' | 'repository'; id: string }>
  archived: boolean
  currentRevision: DocumentRevision
}>
function revision(
  documentId: string,
  version: number,
  content: string,
  authorAccountId: string,
  at: number,
): DocumentRevision {
  if (
    !content.trim() ||
    !authorAccountId.trim() ||
    !Number.isSafeInteger(at) ||
    at < 0 ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw Error('Invalid revision')
  return { documentId, version, content, authorAccountId, createdAt: at }
}
export function createDocument(
  id: string,
  title: string,
  scope: Document['scope'],
  content: string,
  authorAccountId: string,
  at: number,
): Document {
  if (
    !id.trim() ||
    !title.trim() ||
    !scope.id.trim() ||
    !['organization', 'repository'].includes(scope.kind)
  )
    throw Error('Invalid document')
  return {
    id,
    title,
    scope: { ...scope },
    archived: false,
    currentRevision: revision(id, 1, content, authorAccountId, at),
  }
}
export function reviseDocument(
  document: Document,
  expected: number,
  content: string,
  authorAccountId: string,
  at: number,
): Document {
  if (
    document.archived ||
    document.currentRevision.version !== expected ||
    at < document.currentRevision.createdAt
  )
    throw Error('Invalid revision transition')
  return {
    ...document,
    currentRevision: revision(document.id, expected + 1, content, authorAccountId, at),
  }
}
