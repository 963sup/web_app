import { createFileRoute } from '@tanstack/react-router'
import { DiscussionsList } from '../../modules/discussions/presentation/discussions-list.components'
import type { DiscussionListView } from '../../modules/discussions/presentation/discussions-list.components'
import { callWorkspace } from '../app/workspace-api'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/$owner/$repo/discussions/')({
  component: DiscussionsListPage,
})

function DiscussionsListPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<DiscussionListView>(
    'discussions:' + owner + ':' + repo,
    () => callWorkspace<DiscussionListView>({ op: 'discussion', owner, repo, action: 'list' }),
  )

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '無法載入討論清單。'}
      </p>
    )

  return (
    <DiscussionsList
      owner={owner}
      repo={repo}
      data={data}
      onCreate={async (payload) => {
        const res = await callWorkspace<{ number: number }>({
          op: 'discussion',
          owner,
          repo,
          action: 'create',
          ...payload,
        })
        reload()
        return res
      }}
    />
  )
}
