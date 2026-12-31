import { createFileRoute } from '@tanstack/react-router'
import { ProjectBoard } from '../../modules/project/presentation/project-board.components'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/users/$owner/projects/$number')({
  component: UserProjectPage,
})

function UserProjectPage() {
  const { owner, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace('project:' + owner + ':' + number, () =>
    callWorkspace({ op: 'project', owner, action: 'view', number }),
  )

  const home = useWorkspace('owner:' + owner, () => callWorkspace({ op: 'owner', owner: owner }))
  return (
    <PageLayout
      crumbs={[{ label: owner, to: '/' + owner }, { label: '專案' }]}
      loading={loading}
      error={error}
    >
      {data && (
        <ProjectBoard
          data={data}
          repositories={(home.data?.repos ?? []).map((repo) => ({ owner: owner, name: repo.name }))}
          loadIssues={async (issueOwner, repo) =>
            (
              await callWorkspace({
                op: 'issue',
                owner,
                repo,
                action: 'list',
              })
            ).items
          }
          onMutate={async (payload) => {
            await callWorkspace({ op: 'project', owner, number, ...payload })
            reload()
          }}
        />
      )}
    </PageLayout>
  )
}
