import { createFileRoute } from '@tanstack/react-router'
import { IssuesList } from '../../modules/issues/presentation/issues-list.components'
import type {
  IssueListView,
  MilestoneListView,
} from '../../modules/issues/presentation/issues-list.components'
import { callWorkspace } from '../app/workspace-api'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/$owner/$repo/issues/')({ component: IssuesListPage })

function IssuesListPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<IssueListView>(
    'issues:' + owner + ':' + repo,
    () => callWorkspace<IssueListView>({ op: 'issue', owner, repo, action: 'list' }),
  )
  const milestones = useWorkspace<MilestoneListView>('milestones:' + owner + ':' + repo, () =>
    callWorkspace<MilestoneListView>({ op: 'milestone', owner, repo, action: 'list' }),
  )

  if (loading) return <p className="text-sm text-slate-400">載入中…</p>
  if (error || !data)
    return (
      <p
        role="alert"
        className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
      >
        {error || '無法載入議題清單。'}
      </p>
    )

  return (
    <IssuesList
      owner={owner}
      repo={repo}
      data={data}
      milestones={milestones.data}
      onCreateIssue={async (payload) => {
        const res = await callWorkspace<{ number: number }>({
          op: 'issue',
          owner,
          repo,
          action: 'create',
          ...payload,
        })
        reload()
        return res
      }}
      onCreateMilestone={async (payload) => {
        await callWorkspace({
          op: 'milestone',
          owner,
          repo,
          action: 'create',
          ...payload,
        })
        milestones.reload()
      }}
      onToggleMilestoneState={async (number, state) => {
        await callWorkspace({
          op: 'milestone',
          owner,
          repo,
          action: 'state',
          number,
          state,
        })
        milestones.reload()
      }}
    />
  )
}
