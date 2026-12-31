export type ProjectFieldView = {
  id: string
  name: string
  kind: 'text' | 'number' | 'date' | 'single_select' | 'iteration'
  options: ReadonlyArray<{ id: string; name: string }>
  iterations: ReadonlyArray<{ id: string; title: string; startDate: number; durationDays: number }>
}
export type ProjectView = {
  risk: {
    visible: number
    open: number
    conflicts: number
    closedWithOpen: boolean
    samples: Array<{ title: string; status: string }>
  }
  project: { id: string; number: number; title: string; description: string; closed: boolean }
  nextState: 'open' | 'closed' | null
  canWrite: boolean
  fields: Array<ProjectFieldView>
  items: Array<{
    id: string
    kind: 'draft' | 'issue'
    title: string
    status: 'todo' | 'in_progress' | 'done'
    fieldValues: Record<string, string | number>
    redacted: boolean
    issueState: 'open' | 'closed' | null
    issueRef: { ownerHandle: string; repo: string; number: number } | null
  }>
}
export type RepoProjectsView = {
  ownerKind: 'personal' | 'organization'
  ownerSlug: string
  canViewOwnerProjects: boolean
  projects: Array<OwnerProjectItem & { linkedCount: number }>
}
export type OwnerProjectItem = {
  number: number
  title: string
  description: string
  closed: boolean
}
