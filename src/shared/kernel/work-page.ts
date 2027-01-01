export function workPage<T extends { id: string; createdAt: number; updatedAt: number }>(
  items: ReadonlyArray<T>,
  filter: { sort?: 'created' | 'updated'; limit?: number; cursor?: string },
) {
  const key = filter.sort === 'created' ? 'createdAt' : 'updatedAt'
  const sorted = [...items].sort((a, b) => b[key] - a[key] || b.id.localeCompare(a.id))
  const limit = Math.min(Math.max(Math.trunc(filter.limit ?? 25) || 25, 1), 100)
  const offset = Number.parseInt(filter.cursor ?? '', 10)
  const start = Number.isSafeInteger(offset) && offset > 0 ? offset : 0
  const end = start + limit
  return { page: sorted.slice(start, end), nextCursor: end < sorted.length ? String(end) : null }
}
