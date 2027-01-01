import { ProjectRepoList } from '../../modules/project/ui'
import { createFileRoute } from '@tanstack/react-router'
import { callWorkspace } from '../web/workspace-api'
import { WorkspaceStatus } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/projects/')({
  component: RepoProjectsPage,
})

function RepoProjectsPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace('repoProjects:' + owner + ':' + repo, () =>
    callWorkspace({ op: 'repoProjects', owner, repo }),
  )

  if (!data) return <WorkspaceStatus {...{ loading, error, reload }} />

  return (
    <ProjectRepoList
      data={data}
      onCreate={async (payload) => {
        const res = await callWorkspace({
          op: 'project',
          owner,
          action: 'create',
          ...payload,
        })
        reload()
        return res
      }}
    />
  )
}
