import { DiscussionsList, parseDiscussionsList } from '../../modules/discussions/ui'
import { createFileRoute } from '@tanstack/react-router'
import { callWorkspace } from '../web/workspace-api'
import { WorkspaceStatus } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/discussions/')({
  validateSearch: (s: Record<string, unknown>) => ({
    ...parseDiscussionsList(s),
    ...(s.compose === true ? { compose: true } : {}),
  }),
  component: DiscussionsListPage,
})

function DiscussionsListPage() {
  const { compose, ...filters } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace('discussions:' + owner + ':' + repo, () =>
    callWorkspace({ op: 'discussion', owner, repo, action: 'list' }),
  )

  if (!data) return <WorkspaceStatus {...{ loading, error, reload }} />

  return (
    <DiscussionsList
      filters={filters}
      setFilters={(next) =>
        void navigate({ search: { ...next, compose }, replace: true, resetScroll: false })
      }
      key={data.repositoryId + String(compose)}
      {...{ compose, owner, repo, data }}
      onCreate={async (payload) => {
        const res = await callWorkspace({
          op: 'discussion',
          owner,
          repo,
          action: 'create',
          ...payload,
        })
        reload()
        if (compose)
          void navigate({
            to: '/$owner/$repo/discussions/$number',
            params: { owner, repo, number: String(res.number) },
            replace: true,
          })
        return res
      }}
    />
  )
}
