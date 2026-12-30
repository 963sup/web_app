export function canMilestone(allowed: boolean) {
  return allowed
}

export function assertMilestoneDeletable(linkedIssueCount: number) {
  if (linkedIssueCount > 0) throw Error('Milestone has linked issues')
}
