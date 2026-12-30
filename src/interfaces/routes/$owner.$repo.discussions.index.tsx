import { createFileRoute } from '@tanstack/react-router'
import { DiscussionsList } from '../../modules/discussions/presentation/discussions-list.components'
import type { DiscussionListView } from '../../modules/discussions/presentation/discussions-list.components'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/discussions/')({
  validateSearch: (s: Record<string, unknown>): { compose?: boolean } =>
    s.compose === true ? { compose: true } : {},
  component: DiscussionsListPage,
})

function DiscussionsListPage() {
  const { compose } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<DiscussionListView>(
    'discussions:' + owner + ':' + repo,
    () => callWorkspace<DiscussionListView>({ op: 'discussion', owner, repo, action: 'list' }),
  )

  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <p role="alert" className="border-y border-destructive/40 py-2.5 text-sm text-destructive">
        {error || '無法載入討論清單。'}
      </p>
    )

  return (
    <DiscussionsList
      key={data.repositoryId + String(compose)}
      compose={compose}
      owner={owner}
      repo={repo}
      data={data}
      onCreate={async (payload) => {
        const res = await callWorkspace<{ number: number }>({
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
