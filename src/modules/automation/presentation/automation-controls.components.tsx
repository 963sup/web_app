import type { WorkflowCommand } from '../application/automation-api.dtos'
import type { ActionsView, Person, RevisionItem } from '../application/automation-workspace.dtos'

export const cardClass = 'space-y-3 rounded-xl border bg-card p-4'
/** URL search state for selecting a workflow, run, or management mode on the Actions page. */
export type Selection = {
  flow?: string
  run?: string
  mode?: 'new' | 'configure' | 'edit' | 'dispatch'
}

type SendCommand = (command: WorkflowCommand) => Promise<{
  person?: Person
  error?: string
  id?: string
  runId?: string
  revisions?: Array<RevisionItem>
}>

export type Props = {
  data: ActionsView
  owner: string
  repo: string
  search: Selection
  reload: () => void
  go: (next: Selection) => Promise<void>
  send: SendCommand
}

export type Controls = Pick<Props, 'owner' | 'repo'> & {
  busy: boolean
  submit: (command: WorkflowCommand) => Promise<void>
}
export type WorkflowControls = Controls &
  Pick<Props, 'send'> & {
    link: (search: Selection) => {
      to: '/$owner/$repo/actions'
      params: Pick<Props, 'owner' | 'repo'>
      search: Selection
    }
  }

export type Submission = 'idle' | 'pending' | { error: string }
