import { createFileRoute } from '@tanstack/react-router'
import { ProjectBoard } from '../../modules/project/presentation/project-board.components'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/orgs/$org/projects/$number')({ component: OrgProjectPage })

function OrgProjectPage() {
  const { org, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace('project:' + org + ':' + number, () =>
    callWorkspace({ op: 'project', owner: org, action: 'view', number }),
  )

  const home = useWorkspace('owner:' + org, () => callWorkspace({ op: 'owner', owner: org }))
  return (
    <PageLayout
      crumbs={[{ label: org, to: '/' + org }, { label: '專案' }]}
      loading={loading}
      error={error}
    >
      {data && (
        <ProjectBoard
          data={data}
          repositories={(home.data?.repos ?? []).map((repo) => ({ owner: org, name: repo.name }))}
          loadIssues={async (owner, repo) =>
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
            await callWorkspace({ op: 'project', owner: org, number, ...payload })
            reload()
          }}
        />
      )}
    </PageLayout>
  )
}
