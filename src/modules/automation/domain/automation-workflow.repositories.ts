import type { Grant } from './automation-grant.aggregates'
import type { Run, TriggerReceipt } from './automation-run.aggregates'
import type { Workflow, WorkflowRevision } from './automation-workflow.aggregates'

/** Audit metadata emitted atomically inside workflow, grant, and run transactions. */
export type WorkflowAuditTarget = {
  id: string
  revision: number
  generation: number
  grantId?: string
}

/** Persistence port owning workflows, immutable revisions, independent grants, receipts, and runs. */
export type WorkflowStore = {
  subscriptions: (repo: string, milestone: string) => Promise<Array<Workflow>>
  receipt: (repo: string, key: string) => Promise<TriggerReceipt | undefined>
  claim: (repo: string, receipt: TriggerReceipt) => void
  grant: (repo: string, id: string) => Promise<Grant | undefined>
  saveGrant: (repo: string, grant: Grant) => void
  names: (repo: string) => Promise<Array<{ id: string; name: string }>>
  list: (repo: string, limit?: number) => Promise<{ flows: Array<Workflow>; runs: Array<Run> }>
  flow: (repo: string, id: string) => Promise<Workflow | undefined>
  revisions: (repo: string, id: string) => Promise<Array<WorkflowRevision>>
  nextRunNumber: (repo: string) => Promise<number>
  publish: (repo: string, workflow: Workflow) => void
  update: (repo: string, workflow: Workflow) => void
  run: (repo: string, id: string) => Promise<Run | undefined>
  put: (repo: string, run: Run) => void
  audit: (
    repo: string,
    actor: string,
    action: string,
    at: number,
    target?: WorkflowAuditTarget,
    run?: string,
    issue?: number | null,
    eventId?: string,
  ) => void
}
