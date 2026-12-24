import { createFileRoute } from '@tanstack/react-router'
import { CollaborationRepositoryOverview } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import type { RepoDetailView } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import { callWorkspace } from '../app/workspace-api'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/$owner/$repo/')({ component: RepoIndexPage })

function RepoIndexPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<RepoDetailView>(
    'repo:' + owner + ':' + repo,
    () => callWorkspace<RepoDetailView>({ op: 'repo', owner, repo }),
  )

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '無法載入儲存庫。'}
      </p>
    )

  return (
    <CollaborationRepositoryOverview
      data={data}
      onMutate={async (payload) => {
        await callWorkspace({ op: 'repoAction', owner, repo, ...payload })
        reload()
      }}
    />
  )
}
