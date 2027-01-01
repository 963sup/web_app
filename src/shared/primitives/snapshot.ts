export type Snapshot = { id: string; data: () => Record<string, unknown> | undefined }
export function readSnapshot<T>(
  doc: Snapshot,
  restore: (id: string, fields: Record<string, unknown>) => T,
) {
  const fields = doc.data()
  return fields === undefined ? undefined : restore(doc.id, fields)
}
export function requiredSnapshot<T>(
  doc: Snapshot,
  restore: (id: string, fields: Record<string, unknown>) => T,
) {
  const value = readSnapshot(doc, restore)
  if (value === undefined) throw Error('Missing record')
  return value
}

// Each transaction constructs its own reader per collection. Writes replace cached reads.
export function snapshotReader<T>(
  fetch: (id: string) => Promise<Snapshot>,
  restore: (id: string, fields: Record<string, unknown>) => T,
) {
  const reads = new Map<string, Promise<T | undefined>>()
  return {
    get(this: void, id: string) {
      let read = reads.get(id)
      if (!read) {
        read = fetch(id).then((doc) => readSnapshot(doc, restore))
        reads.set(id, read)
      }
      return read
    },
    set(id: string, value: T | undefined) {
      reads.set(id, Promise.resolve(value))
    },
    forget(id: string) {
      reads.delete(id)
    },
  }
}

// Bind to a single transaction. Only use for values immutable during that operation.
export function readOnce<T>(load: (id: string) => Promise<T>) {
  const reads = new Map<string, Promise<T>>()
  return (id: string) => {
    const value = reads.get(id) ?? load(id)
    reads.set(id, value)
    return value
  }
}
