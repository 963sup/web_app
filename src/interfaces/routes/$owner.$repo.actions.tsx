import { createFileRoute } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Workflows } from '../../modules/automation/presentation/automation-workflows.components'
import type { Selection } from '../../modules/automation/presentation/automation-workflows.components'
import { useWorkspace } from './-workspace'
import { callWorkspace } from '../web/workspace-api'
import { Button } from '../shadcn/button'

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
    navigate = Route.useNavigate(),
    client = useQueryClient()
  const base = { op: 'actions', owner, repo } as const
  const { data, error, loading, reload } = useWorkspace('actions:' + owner + ':' + repo, () =>
    callWorkspace({ ...base, action: 'list' }),
  )
  if (loading) return <p>載入中…</p>
  if (error || !data)
    return (
      <p role="alert">
        {error || '無法讀取 Actions'}
        <Button onClick={reload}>重試</Button>
      </p>
    )
  return (
    <Workflows
      key={JSON.stringify([data.repositoryId, search])}
      {...{ owner, repo, data, search, reload }}
      go={(next) => navigate({ search: next })}
      send={async (command) => {
        const answer = await callWorkspace({
          ...command,
          ...base,
          repositoryId: data.repositoryId,
        })
        if (
          !('error' in answer) &&
          command.action !== 'candidate' &&
          command.action !== 'revisions'
        )
          await client.invalidateQueries({ queryKey: ['workspace'] })
        return answer
      }}
    />
  )
}
