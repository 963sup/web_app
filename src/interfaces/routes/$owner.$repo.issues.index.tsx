import { IssuesList, parseIssuesList } from '../../modules/issues/ui'
import { createFileRoute } from '@tanstack/react-router'
import { callWorkspace } from '../web/workspace-api'
import { WorkspaceStatus } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/issues/')({
  validateSearch: parseIssuesList,
  component: IssuesListPage,
})

function IssuesListPage() {
  const navigate = Route.useNavigate()
  const filters = Route.useSearch()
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
  if (!data) return <WorkspaceStatus {...{ loading, error, reload }} />

  return (
    <IssuesList
      filters={filters}
      setFilters={(next) =>
        void navigate({ search: { ...next }, replace: true, resetScroll: false })
      }
      {...{ owner, repo, data }}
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
