import { createFileRoute } from '@tanstack/react-router'
import { IssuesList } from '../../modules/issues/presentation/issues-list.components'
import type {
  IssueListView,
  MilestoneListView,
} from '../../modules/issues/presentation/issues-list.components'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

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

  const names = useWorkspace<{ flows: Array<{ id: string; name: string }> }>(
    'workflowNames:' + owner + ':' + repo,
    () => callWorkspace({ op: 'actions', action: 'names', owner, repo }),
  )
  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <p role="alert" className="border-y border-destructive/40 py-2.5 text-sm text-destructive">
        {error || '無法載入議題清單。'}
      </p>
    )

  return (
    <IssuesList
      owner={owner}
      repo={repo}
      data={data}
      milestones={milestones.data}
      workflows={names.error ? [] : (names.data?.flows ?? [])}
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
