import { createFileRoute } from '@tanstack/react-router'
import { DiscussionsDetail } from '../../modules/discussions/presentation/discussions-detail.components'
import type { DiscussionDetailView } from '../../modules/discussions/presentation/discussions-detail.components'
import { callWorkspace } from '../web/workspace-api'
import { useThread } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/discussions/$number')({
  component: DiscussionDetailPage,
})

function DiscussionDetailPage() {
  const { owner, repo, number } = Route.useParams()
  const { data, loading, error, readError, refresh } = useThread<DiscussionDetailView>(
    'discussion:' + owner + ':' + repo + ':' + number,
    number,
    () =>
      callWorkspace<DiscussionDetailView>({
        op: 'discussion',
        owner,
        repo,
        action: 'view',
        number: Number(number),
      }),
    (view) => view.discussion.number,
  )

  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <p role="alert" className="border-y border-destructive/40 py-2.5 text-sm text-destructive">
        {error || '找不到此討論或無權檢視。'}
      </p>
    )

  return (
    <>
      {readError && <p role="alert">無法同步已讀狀態</p>}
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
          refresh(`discussions:${owner}:${repo}`)
        }}
      />
    </>
  )
}
