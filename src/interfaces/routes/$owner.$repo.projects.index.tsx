import { createFileRoute } from '@tanstack/react-router'
import { ProjectRepoList } from '../../modules/project/presentation/project-list.components'
import { callWorkspace } from '../web/workspace-api'
import { Button } from '../shadcn/button'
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
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 border-y border-destructive/40 py-2.5 text-sm text-destructive"
      >
        <span>{error || '無法載入專案清單。'}</span>
        <Button variant="outline" size="sm" onClick={reload}>
          重試
        </Button>
      </div>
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
