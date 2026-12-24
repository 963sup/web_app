export const maxSubissueDepth = 8
export const maxSubissuesPerParent = 100
export const maxDependenciesPerIssue = 50
export const maxDependencyTraversalDepth = 10

export function canIssueRelation(permission: 'read' | 'write' | 'admin') {
  return permission === 'write' || permission === 'admin'
}

export function assertSubissueValid(
  parentIssueId: string,
  childIssueId: string,
  parentAncestorIds: ReadonlyArray<string>,
  existingChildCount: number,
) {
  if (parentIssueId === childIssueId) throw Error('Sub-issue cycle detected')
  if (parentAncestorIds.includes(childIssueId)) throw Error('Sub-issue cycle detected')
  if (parentAncestorIds.length + 1 >= maxSubissueDepth)
    throw Error('Sub-issue depth limit exceeded')
  if (existingChildCount >= maxSubissuesPerParent) throw Error('Sub-issue limit exceeded')
}

export function assertDependencyValid(
  blockedIssueId: string,
  blockingIssueId: string,
  existingBlockedByCount: number,
  reachableBlockingIds: ReadonlySet<string>,
) {
  if (blockedIssueId === blockingIssueId) throw Error('Dependency cycle detected')
  if (reachableBlockingIds.has(blockedIssueId)) throw Error('Dependency cycle detected')
  if (existingBlockedByCount >= maxDependenciesPerIssue) throw Error('Dependency limit exceeded')
}
