import { useReadReceipt } from '../../modules/notifications/ui'
import { DiscussionsDetail } from '../../modules/discussions/ui'
import { createFileRoute } from '@tanstack/react-router'
import { WorkspaceStatus } from './-shell'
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

  if (!data) return <WorkspaceStatus {...{ loading, error, reload }} />

  return (
    <>
      {readError && <p role="alert">無法同步已讀狀態</p>}
      <DiscussionsDetail
        {...{ owner, repo, data }}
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
