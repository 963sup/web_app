import type { documentId } from './operations-resource.value-objects'

export type Document = {
  id: ReturnType<typeof documentId>
  name: string
  repositoryId: string
  version: number
  archived: boolean
}
export type Revision = {
  id: string
  document: string
  version: number
  body: string
  actor: string
  at: number
}
export function nextVersion(head: number, expected: number, archived: boolean) {
  if (archived || head !== expected || !Number.isSafeInteger(head + 1))
    throw Error('Stale revision')
  return head + 1
}
export function content(body?: string) {
  if (typeof body !== 'string' || !body.trim() || body.length > 8000) throw Error('Invalid text')
  return body
}
