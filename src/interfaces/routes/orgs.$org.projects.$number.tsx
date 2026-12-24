import { createFileRoute } from '@tanstack/react-router'
import { ProjectBoard } from '../../modules/project/presentation/project-board.components'
import type { ProjectView } from '../../modules/project/presentation/project-board.components'
import { callWorkspace } from '../app/workspace-api'
import { Shell } from '../components/workspace-shell'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/orgs/$org/projects/$number')({ component: OrgProjectPage })

function OrgProjectPage() {
  const { org, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<ProjectView>(
    'project:' + org + ':' + number,
    () => callWorkspace<ProjectView>({ op: 'project', owner: org, action: 'view', number }),
  )

  return (
    <Shell
      crumbs={[{ label: org, to: '/' + org }, { label: 'Project #' + number }]}
      loading={loading}
      error={error}
    >
      {data && (
        <ProjectBoard
          data={data}
          onMutate={async (payload, op = 'project') => {
            await callWorkspace({ op, owner: org, number, ...payload })
            reload()
          }}
        />
      )}
    </Shell>
  )
}
