export function canSubscription(
  permission: 'read' | 'triage' | 'moderate' | 'write' | 'maintain' | 'admin' | null,
): boolean {
  return Boolean(permission)
}

export function canManagePreference(actorId: string, targetAccountId: string): boolean {
  return Boolean(actorId) && actorId === targetAccountId
}
