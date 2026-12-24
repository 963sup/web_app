import { createFileRoute } from '@tanstack/react-router'
import { IssuesDetail } from '../../modules/issues/presentation/issues-detail.components'
import type {
  IssueDetailView,
  IssueMilestoneOption,
  IssueRelationView,
} from '../../modules/issues/presentation/issues-detail.components'
import { NotificationSubscriptionButton } from '../../modules/notifications/presentation/notifications-inbox.components'
import type { SubscriptionView } from '../../modules/notifications/presentation/notifications-inbox.components'
import { callWorkspace } from '../app/workspace-api'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/$owner/$repo/issues/$number')({ component: IssueDetailPage })

function IssueDetailPage() {
  const { owner, repo, number } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<IssueDetailView>(
    `issue:${owner}:${repo}:${number}`,
    () => callWorkspace<IssueDetailView>({ op: 'issue', owner, repo, action: 'view', number }),
  )
  const relations = useWorkspace<IssueRelationView>(`rel:${owner}:${repo}:${number}`, () =>
    callWorkspace<IssueRelationView>({ op: 'issueRelation', owner, repo, action: 'view', number }),
  )
  const milestones = useWorkspace<{ milestones: Array<IssueMilestoneOption> }>(
    `ms:${owner}:${repo}`,
    () =>
      callWorkspace<{ milestones: Array<IssueMilestoneOption> }>({
        op: 'milestone',
        owner,
        repo,
        action: 'list',
      }),
  )
  const sub = useWorkspace<SubscriptionView>(`sub:issue:${owner}:${repo}:${number}`, () =>
    callWorkspace<SubscriptionView>({
      op: 'subscription',
      owner,
      repo,
      action: 'get',
      threadKind: 'issue',
      threadNumber: Number(number),
    }),
  )

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '找不到此議題。'}
      </p>
    )

  return (
    <IssuesDetail
      owner={owner}
      repo={repo}
      data={data}
      relations={relations.data}
      milestones={milestones.data?.milestones ?? []}
      subscriptionSlot={
        <NotificationSubscriptionButton
          state={sub.data?.thread ?? null}
          onToggle={async (state) => {
            await callWorkspace({
              op: 'subscription',
              owner,
              repo,
              number,
              action: 'setThread',
              threadKind: 'issue',
              threadNumber: data.issue.number,
              state,
            })
            sub.reload()
          }}
        />
      }
      onMutate={async (payload, op = 'issue') => {
        await callWorkspace({ op, owner, repo, number, ...payload })
        reload()
        if (op === 'issueRelation') relations.reload()
      }}
    />
  )
}
