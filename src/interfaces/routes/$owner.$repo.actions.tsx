import { Workflows, useActions } from '../../modules/automation/ui'
import type { Selection } from '../../modules/automation/ui'
import { createFileRoute } from '@tanstack/react-router'

import { callWorkspace } from '../web/workspace-api'
import { workspaceLoadError } from './-workspace'
import { WorkspaceStatus } from './-shell'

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
  const { data, isError, isPending, error, refetch } = useActions(owner, repo, search.run, () =>
    callWorkspace({ ...base, action: 'list' }),
  )
  const reload = () => void refetch()
  if (isPending || isError)
    return <WorkspaceStatus loading={isPending} error={workspaceLoadError(error)} reload={reload} />
  return (
    <Workflows
      key={JSON.stringify([data.repositoryId, search])}
      {...{ owner, repo, data, search, reload }}
      go={(next) => navigate({ search: next })}
      send={(command) => callWorkspace({ ...command, ...base, repositoryId: data.repositoryId })}
    />
  )
}
