import { createFileRoute } from '@tanstack/react-router'
import { ProjectBoard } from '../../modules/project/presentation/project-board.components'
import type { ProjectView } from '../../modules/project/presentation/project-board.components'
import { callWorkspace } from '../app/workspace-api'
import { Shell } from '../components/workspace-shell'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/users/$owner/projects/$number')({
  component: UserProjectPage,
})

function UserProjectPage() {
  const { owner, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<ProjectView>(
    'project:' + owner + ':' + number,
    () => callWorkspace<ProjectView>({ op: 'project', owner, action: 'view', number }),
  )

  return (
    <Shell
      crumbs={[{ label: owner, to: '/' + owner }, { label: 'Project #' + number }]}
      loading={loading}
      error={error}
    >
      {data && (
        <ProjectBoard
          data={data}
          onMutate={async (payload, op = 'project') => {
            await callWorkspace({ op, owner, number, ...payload })
            reload()
          }}
        />
      )}
    </Shell>
  )
}
