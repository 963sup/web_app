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
