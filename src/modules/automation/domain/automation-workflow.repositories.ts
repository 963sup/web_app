import type { Run, Workflow } from './automation-workflow.aggregates'

export type WorkflowStore = {
  subscriptions: (repo: string, milestone: string) => Promise<Array<Workflow>>
  receipt: (repo: string, key: string) => Promise<string | undefined>
  claim: (repo: string, key: string, id: string) => void
  names: (repo: string) => Promise<Array<{ id: string; name: string }>>
  list: (repo: string) => Promise<{ flows: Array<Workflow>; runs: Array<Run> }>
  flow: (repo: string, id: string) => Promise<Workflow | undefined>
  publish: (repo: string, f: Workflow) => void
  update: (repo: string, f: Workflow) => void
  run: (repo: string, id: string) => Promise<Run | undefined>
  put: (repo: string, r: Run) => void
  audit: (
    repo: string,
    actor: string,
    action: string,
    at: number,
    target?: { id: string; revision: number; generation: number; grant?: number },
    run?: string,
    issue?: number | null,
    eventId?: string,
  ) => void
}
