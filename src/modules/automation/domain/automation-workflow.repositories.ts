import type { Run, Workflow } from './automation-workflow.aggregates'

export type WorkflowStore = {
  names: (repo: string) => Promise<Array<{ id: string; name: string }>>
  list: (repo: string) => Promise<{ flows: Array<Workflow>; runs: Array<Run> }>
  flow: (repo: string, id: string) => Promise<Workflow | undefined>
  save: (repo: string, f: Workflow) => void
  run: (repo: string, id: string) => Promise<Run | undefined>
  put: (repo: string, r: Run) => void
  audit: (
    repo: string,
    actor: string,
    action: string,
    at: number,
    id?: string,
    version?: number,
    run?: string,
    issue?: number | null,
  ) => void
}
