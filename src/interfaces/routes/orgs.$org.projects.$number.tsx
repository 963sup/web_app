import { createFileRoute } from '@tanstack/react-router'
import { ProjectBoard } from '../../modules/project/presentation/project-board.components'
import type { ProjectView } from '../../modules/project/presentation/project-board.components'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/orgs/$org/projects/$number')({ component: OrgProjectPage })

function OrgProjectPage() {
  const { org, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<ProjectView>(
    'project:' + org + ':' + number,
    () => callWorkspace<ProjectView>({ op: 'project', owner: org, action: 'view', number }),
  )

  const home = useWorkspace<{ repos: Array<{ name: string }> }>('project-repos:' + org, () =>
    callWorkspace({ op: 'owner', owner: org }),
  )
  return (
    <PageLayout
      crumbs={[{ label: org, to: '/' + org }, { label: 'Project #' + number }]}
      loading={loading}
      error={error}
    >
      {data && (
        <ProjectBoard
          data={data}
          repositories={(home.data?.repos ?? []).map((repo) => ({ owner: org, name: repo.name }))}
          loadIssues={async (owner, repo) =>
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
            await callWorkspace({ op, owner: org, number, ...payload })
            reload()
          }}
        />
      )}
    </PageLayout>
  )
}
