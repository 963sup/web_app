export function canMilestone(permission: 'read' | 'write' | 'admin') {
  return permission === 'write' || permission === 'admin'
}

export function assertMilestoneDeletable(linkedIssueCount: number) {
  if (linkedIssueCount > 0) throw Error('Milestone has linked issues')
}
