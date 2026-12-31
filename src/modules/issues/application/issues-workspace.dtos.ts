export type RelationItem = {
  removeAction: 'removeSubIssue' | 'removeBlockedBy' | null
  issueId: string
  redacted: boolean
  title: string
  state: 'open' | 'closed' | null
  ref: { ownerHandle: string; repo: string; number: number } | null
}
export type IssueDetailView = {
  reactions: Array<{ kind: 'thumbsUp' | 'heart'; count: number; active: boolean }>
  issue: {
    id: string
    number: number
    title: string
    body: string
    state: 'open' | 'closed'
    stateReason: string | null
    labels: ReadonlyArray<string>
    assignees: ReadonlyArray<string>
    assigneeEntries: Array<{ id: string; label: string }>
    milestoneNumber: number | null
    author: string
    authorLabel: string
    createdAt: number
  }
  milestone: { number: number; title: string; state: 'open' | 'closed' } | null
  comments: Array<{
    id: string
    author: string
    authorLabel: string
    body: string
    createdAt: number
  }>
  canWrite: boolean
  stateAction:
    | { state: 'closed'; reason: 'completed' }
    | { state: 'open'; reason: 'reopened' }
    | null
  canTriage: boolean
  canComment: boolean
}
export type IssueRelationView = {
  canWrite: boolean
  parent: RelationItem | null
  subIssues: Array<RelationItem>
  blockedBy: Array<RelationItem>
  blocking: Array<RelationItem>
}
export type IssueMilestoneOption = {
  number: number
  title: string
  state: 'open' | 'closed'
}
export type LabelCatalog = Record<string, { name: string; color: string; description: string }>
export type IssueListView = {
  repositoryId: string
  labelCatalog: LabelCatalog
  canManageLabels: boolean
  canTriage: boolean
  canWrite: boolean
  items: Array<{
    id: string
    number: number
    title: string
    state: 'open' | 'closed'
    authorLabel: string
    labels: ReadonlyArray<string>
    assigneeEntries: Array<{ id: string; label: string }>
    milestoneNumber: number | null
    milestoneTitle: string | null
    updatedAt: number
    commentCount: number
  }>
}
export type MilestoneListView = {
  repositoryId: string
  assignable: Array<{ number: number; title: string }>
  canWrite: boolean
  milestones: Array<{
    number: number
    title: string
    description: string
    dueOn: number | null
    canDelete: boolean
    nextState: 'open' | 'closed' | null
    openIssues: number
    closedIssues: number
    state: 'open' | 'closed'
  }>
}
