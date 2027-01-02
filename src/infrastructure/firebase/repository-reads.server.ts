import type { Database, Transaction } from './admin.server'
import { requiredSnapshot } from '../../shared/primitives/snapshot'

export function repositoryReads<T>(
  records: ReturnType<Database['collection']>,
  tx: Transaction,
  restore: (id: string, fields: Record<string, unknown>) => T,
) {
  async function read(field: 'repositoryId' | 'author', value: string | Array<string>) {
    const rows = await tx.get(records.where(field, Array.isArray(value) ? 'in' : '==', value))
    return rows.docs.map((doc) => requiredSnapshot(doc, restore))
  }
  return {
    list: (id: string) => read('repositoryId', id),
    listByAuthor: (id: string) => read('author', id),
    async listByRepositories(ids: ReadonlyArray<string>) {
      const unique = [...new Set(ids)]
      const batches = []
      for (let i = 0; i < unique.length; i += 30)
        batches.push(read('repositoryId', unique.slice(i, i + 30)))
      return (await Promise.all(batches)).flat()
    },
  }
}
