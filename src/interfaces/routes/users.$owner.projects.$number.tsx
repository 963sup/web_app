import { createFileRoute } from '@tanstack/react-router'
import { ProjectBoard } from '../../modules/project/presentation/project-board.components'
import type { ProjectView } from '../../modules/project/presentation/project-board.components'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/users/$owner/projects/$number')({
  component: UserProjectPage,
})

function UserProjectPage() {
  const { owner, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<ProjectView>(
    'project:' + owner + ':' + number,
    () => callWorkspace<ProjectView>({ op: 'project', owner, action: 'view', number }),
  )

  const home = useWorkspace<{ repos: Array<{ name: string }> }>('project-repos:' + owner, () =>
    callWorkspace({ op: 'owner', owner: owner }),
  )
  return (
    <PageLayout
      crumbs={[{ label: owner, to: '/' + owner }, { label: 'Project #' + number }]}
      loading={loading}
      error={error}
    >
      {data && (
        <ProjectBoard
          data={data}
          repositories={(home.data?.repos ?? []).map((repo) => ({ owner: owner, name: repo.name }))}
          loadIssues={async (issueOwner, repo) =>
            (
              await callWorkspace<{ items: Array<{ number: number; title: string }> }>({
                op: 'issue',
                owner,
                repo,
                action: 'list',
              })
            ).items
          }
          onMutate={async (payload, op = 'project') => {
            await callWorkspace({ op, owner, number, ...payload })
            reload()
          }}
        />
      )}
    </PageLayout>
  )
}
