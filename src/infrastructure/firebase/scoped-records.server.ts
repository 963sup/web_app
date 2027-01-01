import type { Database, Transaction } from './admin.server'
import type { Check } from '../../shared/primitives/schema'

export function scopedRecords<T extends { id: string; organizationId: string; accountId: string }>(
  records: ReturnType<Database['collection']>,
  tx: Transaction,
  org: string,
  check: Check<T>,
  validate: (value: T) => void,
) {
  function restore(id: string, data: unknown) {
    if (!check(data) || data.id !== id || data.organizationId !== org) throw Error('Invalid record')
    validate(data)
    return data
  }
  function ref(id: string) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw Error('Invalid record id')
    return records.doc(id)
  }
  return {
    async list(user?: string) {
      const rows = await tx.get(user ? records.where('accountId', '==', user) : records)
      return rows.docs.map((d) => restore(d.id, d.data()))
    },
    async get(id: string) {
      const data = (await tx.get(ref(id))).data()
      return data ? restore(id, data) : null
    },
    create(row: T) {
      tx.create(ref(row.id), restore(row.id, row))
    },
    save(row: T) {
      tx.set(ref(row.id), restore(row.id, row))
    },
  }
}
