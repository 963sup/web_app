import { createFileRoute } from '@tanstack/react-router'
import { ProjectRepoList } from '../../modules/project/presentation/project-list.components'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/projects/')({
  component: RepoProjectsPage,
})

function RepoProjectsPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace('repoProjects:' + owner + ':' + repo, () =>
    callWorkspace({ op: 'repoProjects', owner, repo }),
  )

  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <p role="alert" className="border-y border-destructive/40 py-2.5 text-sm text-destructive">
        {error || '無法載入專案清單。'}
      </p>
    )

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
