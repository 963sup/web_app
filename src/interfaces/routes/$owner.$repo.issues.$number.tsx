import { useReadReceipt } from '../../modules/notifications/presentation/notifications-read.hooks'
import { createFileRoute } from '@tanstack/react-router'
import { IssuesDetail } from '../../modules/issues/presentation/issues-detail.components'
import { ThreadSubscriptionButton } from '../../modules/notifications/presentation/notifications-inbox.components'
import { callWorkspace } from '../web/workspace-api'
import { useInvalidateWorkspace, useThread, useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/issues/$number')({ component: IssueDetailPage })

function IssueDetailPage() {
  const { owner, repo, number } = Route.useParams()
  const invalidate = useInvalidateWorkspace()
  const {
    data,
    loading,
    error,
    read,
    invalidate: refreshScope,
    refresh,
  } = useThread(
    `issue:${owner}:${repo}:${number}`,
    number,
    () => callWorkspace({ op: 'issue', owner, repo, action: 'view', number }),
    (view) => view.issue.number,
  )
  const readError = useReadReceipt(read, callWorkspace, refreshScope)

  const issueOptions = useWorkspace(`issues:${owner}:${repo}`, () =>
    callWorkspace({ op: 'issue', owner, repo, action: 'list' }),
  )
  const relations = useWorkspace(`rel:${owner}:${repo}:${number}`, () =>
    callWorkspace({ op: 'issueRelation', owner, repo, action: 'view', number }),
  )
  const milestones = useWorkspace(`milestones:${owner}:${repo}`, () =>
    callWorkspace({
      op: 'milestone',
      owner,
      repo,
      action: 'list',
    }),
  )
  const sub = useWorkspace(`sub:issue:${owner}:${repo}:${number}`, () =>
    callWorkspace({
      op: 'subscription',
      owner,
      repo,
      action: 'get',
      threadKind: 'issue',
      threadNumber: Number(number),
    }),
  )

  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <p role="alert" className="border-y border-destructive/40 py-2.5 text-sm text-destructive">
        {error || '找不到此議題。'}
      </p>
    )

  return (
    <>
      {readError && <p role="alert">無法同步已讀狀態</p>}
      <IssuesDetail
        owner={owner}
        repo={repo}
        data={data}
        relations={relations.data}
        labelCatalog={issueOptions.data?.labelCatalog ?? {}}
        issueOptions={issueOptions.data?.items ?? []}
        milestones={milestones.data?.milestones ?? []}
        subscriptionSlot={
          <ThreadSubscriptionButton
            nextThread={sub.data?.nextThread ?? null}
            state={sub.data?.thread ?? null}
            onToggle={async (state) => {
              await callWorkspace({
                op: 'subscription',
                owner,
                repo,
                action: 'setThread',
                threadKind: 'issue',
                threadNumber: data.issue.number,
                state,
              })
              sub.reload()
              invalidate('inbox')
            }}
          />
        }
        onMutate={async (payload) => {
          await callWorkspace({ op: 'issue', owner, repo, number, ...payload })
          refresh(`issues:${owner}:${repo}`, payload.action === 'react')
          if (payload.action === 'setMilestone' || payload.action === 'state') milestones.reload()
          if ('op' in payload) relations.reload()
        }}
      />
    </>
  )
}
