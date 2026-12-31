import { createFileRoute } from '@tanstack/react-router'
import { IssuesList } from '../../modules/issues/presentation/issues-list.components'
import { callWorkspace } from '../web/workspace-api'
import { Button } from '../shadcn/button'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/issues/')({ component: IssuesListPage })

function IssuesListPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace('issues:' + owner + ':' + repo, () =>
    callWorkspace({ op: 'issue', owner, repo, action: 'list' }),
  )
  const milestones = useWorkspace('milestones:' + owner + ':' + repo, () =>
    callWorkspace({ op: 'milestone', owner, repo, action: 'list' }),
  )

  const names = useWorkspace('workflowNames:' + owner + ':' + repo, () =>
    callWorkspace({ op: 'actions', action: 'names', owner, repo }),
  )
  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 border-y border-destructive/40 py-2.5 text-sm text-destructive"
      >
        <span>{error || '無法載入議題清單。'}</span>
        <Button variant="outline" size="sm" onClick={reload}>
          重試
        </Button>
      </div>
    )

  return (
    <IssuesList
      owner={owner}
      repo={repo}
      data={data}
      milestones={milestones.data}
      workflows={names.error ? [] : (names.data?.flows ?? [])}
      onCreateIssue={async (payload) => {
        const res = await callWorkspace({
          op: 'issue',
          owner,
          repo,
          action: 'create',
          ...payload,
        })
        reload()
        if (payload.milestoneNumber) milestones.reload()
        return res
      }}
    />
  )
}
