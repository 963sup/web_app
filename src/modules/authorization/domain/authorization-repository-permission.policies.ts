const roles = ['read', 'triage', 'moderate', 'write', 'maintain', 'admin'] as const
export type Level = (typeof roles)[number]
export function grantLevels(kind: 'personal' | 'organization'): ReadonlyArray<Level> {
  return kind === 'organization' ? roles : ['read', 'write']
}
export function isLevel(v: unknown): v is Level {
  return roles.some((r) => r === v)
}
export function capabilities(levels: ReadonlyArray<Level>) {
  const has = (...values: Array<Level>) => values.some((r) => levels.includes(r))
  const admin = has('admin'),
    maintain = admin || has('maintain'),
    write = maintain || has('write'),
    moderate = has('moderate')
  return {
    admin,
    maintain,
    write,
    moderate: moderate || maintain,
    editIssue: moderate || write,
    triage: write || moderate || has('triage'),
  }
}
export function permission(admin: boolean, levels: ReadonlyArray<Level>): Level | null {
  // Display label only. Authorization uses the complete set of capabilities.
  const a = capabilities(levels)
  if (admin || a.admin) return 'admin'
  if (a.maintain) return 'maintain'
  if (a.write) return 'write'
  if (a.moderate) return 'moderate'
  if (a.triage) return 'triage'
  return levels.includes('read') ? 'read' : null
}
export function internalRead(
  internal: string | undefined,
  link: string | undefined,
  member: boolean,
  allowInternal = true,
) {
  return Boolean(allowInternal && internal && internal === link && member)
}
