export type Person = { id: string; label: string }
export type Flow = {
  closed?: boolean
  needsApproval?: boolean
  approved?: boolean
  blocked?: boolean
  approver: string | null
  people?: Array<Person>
  id: string
  revision: number
  generation: number
  canRun: boolean
  nextEnabled: boolean | null
  approvalAction: 'approve' | 'revoke' | null
  enabled: boolean
  name: string
  milestone: string
  labels: Array<string>
  target: string
}
export type Run = {
  event?: { id: string }
  reason?: string
  id: string
  actor: string
  flow: Omit<
    Flow,
    | 'canRun'
    | 'approvalAction'
    | 'nextEnabled'
    | 'generation'
    | 'enabled'
    | 'approved'
    | 'blocked'
    | 'needsApproval'
  >
  started: number
  preview: boolean
  status: string
  conclusion: string | null
  failure: string | null
  canResume: boolean
  result: null | {
    count: number | null
    number: number | null
    outcome: 'expired' | 'clear' | 'preview' | 'existing' | 'created' | 'closed'
  }
}
export type ActionsView = {
  repositoryId: string
  archived: boolean
  canWrite: boolean
  flows: Array<Flow>
  runs: Array<Run>
  milestones: Array<{ number: number; title: string; id: string }>
  labels: Array<string>
}
