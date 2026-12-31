import { useReadReceipt } from '../../modules/notifications/presentation/notifications-read.hooks'
import { createFileRoute } from '@tanstack/react-router'
import { DiscussionsDetail } from '../../modules/discussions/presentation/discussions-detail.components'
import { LoadError } from '../shadcn/load-error'
import { callWorkspace } from '../web/workspace-api'
import { useThread } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/discussions/$number')({
  component: DiscussionDetailPage,
})

function DiscussionDetailPage() {
  const { owner, repo, number } = Route.useParams()
  const {
    data,
    loading,
    error,
    reload,
    read,
    invalidate: refreshScope,
    refresh,
  } = useThread(
    'discussion:' + owner + ':' + repo + ':' + number,
    number,
    () =>
      callWorkspace({
        op: 'discussion',
        owner,
        repo,
        action: 'view',
        number: Number(number),
      }),
    (view) => view.discussion.number,
  )
  const readError = useReadReceipt(read, callWorkspace, refreshScope)

  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <LoadError
        message={error || '找不到此討論或無權檢視。'}
        actionLabel="重試"
        onAction={reload}
      />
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
