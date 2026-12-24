import { createFileRoute } from '@tanstack/react-router'
import { ProjectRepoList } from '../../modules/project/presentation/project-list.components'
import type { RepoProjectsView } from '../../modules/project/presentation/project-list.components'
import { callWorkspace } from '../app/workspace-api'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/$owner/$repo/projects/')({
  component: RepoProjectsPage,
})

function RepoProjectsPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<RepoProjectsView>(
    'repoProjects:' + owner + ':' + repo,
    () => callWorkspace<RepoProjectsView>({ op: 'repoProjects', owner, repo }),
  )

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '無法載入專案清單。'}
      </p>
    )

  return (
    <ProjectRepoList
      data={data}
      onCreate={async (payload) => {
        const res = await callWorkspace<{ number: number }>({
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
