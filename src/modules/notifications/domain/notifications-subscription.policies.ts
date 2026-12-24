export function canSubscription(permission: 'read' | 'write' | 'admin' | null): boolean {
  return permission === 'read' || permission === 'write' || permission === 'admin'
}

export function canManagePreference(actorId: string, targetAccountId: string): boolean {
  return Boolean(actorId) && actorId === targetAccountId
}
