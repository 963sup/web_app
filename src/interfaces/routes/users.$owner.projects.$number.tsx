import { createFileRoute } from '@tanstack/react-router'
import { useProject } from './-project'
import { ProjectBoard } from '../../modules/project/ui'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/users/$owner/projects/$number')({
  component: UserProjectPage,
})

function UserProjectPage() {
  const { owner, number } = Route.useParams()
  const { data, loading, error, crumbs, reload, ...board } = useProject(owner, number)
  return (
    <PageLayout {...{ crumbs, loading, error }}>
      {data && (
        <ProjectBoard
          key={data.project.id}
          data={data}
          {...board}
          onMutate={async (payload) => {
            await callWorkspace({ op: 'project', owner, number, ...payload })
            reload()
          }}
        />
      )}
    </PageLayout>
  )
}
