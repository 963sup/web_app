import { createFileRoute } from '@tanstack/react-router'
import { DiscussionsDetail } from '../../modules/discussions/presentation/discussions-detail.components'
import type { DiscussionDetailView } from '../../modules/discussions/presentation/discussions-detail.components'
import { callWorkspace } from '../app/workspace-api'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/$owner/$repo/discussions/$number')({
  component: DiscussionDetailPage,
})

function DiscussionDetailPage() {
  const { owner, repo, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<DiscussionDetailView>(
    'discussion:' + owner + ':' + repo + ':' + number,
    () =>
      callWorkspace<DiscussionDetailView>({
        op: 'discussion',
        owner,
        repo,
        action: 'view',
        number: Number(number),
      }),
  )

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '找不到此討論或無權檢視。'}
      </p>
    )

  return (
    <DiscussionsDetail
      owner={owner}
      repo={repo}
      data={data}
      onMutate={async (payload) => {
        await callWorkspace({
          op: 'discussion',
          owner,
          repo,
          number: Number(number),
          ...payload,
        })
        reload()
      }}
    />
  )
}
