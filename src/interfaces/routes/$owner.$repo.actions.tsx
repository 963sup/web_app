import { createFileRoute } from '@tanstack/react-router'

import {
  Workflows,
  useActions,
} from '../../modules/automation/presentation/automation-workflows.components'
import type { Selection } from '../../modules/automation/presentation/automation-workflows.components'

import { callWorkspace } from '../web/workspace-api'
import { workspaceLoadError } from './-workspace'
import { LoadError } from '../shadcn/load-error'

export const Route = createFileRoute('/$owner/$repo/actions')({
  validateSearch: (s): Selection => ({
    flow: typeof s.flow === 'string' ? s.flow : undefined,
    run: typeof s.run === 'string' ? s.run : undefined,
    mode:
      s.mode === 'new' || s.mode === 'configure' || s.mode === 'edit' || s.mode === 'dispatch'
        ? s.mode
        : undefined,
  }),
  component: Page,
})
function Page() {
  const { owner, repo } = Route.useParams(),
    search = Route.useSearch(),
    navigate = Route.useNavigate()
  const base = { op: 'actions', owner, repo } as const
  const { data, isError, isPending, refetch } = useActions(owner, repo, search.run, () =>
    callWorkspace({ ...base, action: 'list' }),
  )
  const reload = () => void refetch()
  if (isPending) return <p>載入中…</p>
  if (isError)
    return <LoadError message={workspaceLoadError} actionLabel="重試" onAction={reload} />
  return (
    <Workflows
      key={JSON.stringify([data.repositoryId, search])}
      {...{ owner, repo, data, search, reload }}
      go={(next) => navigate({ search: next })}
      send={(command) => callWorkspace({ ...command, ...base, repositoryId: data.repositoryId })}
    />
  )
}
