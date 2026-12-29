import { createFileRoute } from '@tanstack/react-router'
import { CollaborationRepositoryOverview } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import type { RepoDetailView } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import { NotificationSubscriptionButton } from '../../modules/notifications/presentation/notifications-inbox.components'
import type { SubscriptionView } from '../../modules/notifications/presentation/notifications-inbox.components'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/')({
  validateSearch: (search: Record<string, unknown>): { section?: 'settings' } =>
    search.section === 'settings' ? { section: 'settings' } : {},
  component: RepoIndexPage,
})

function RepoIndexPage() {
  const { owner, repo } = Route.useParams()
  const { section = null } = Route.useSearch()
  const { data, loading, error, reload } = useWorkspace<RepoDetailView>(
    'repo:' + owner + ':' + repo,
    () => callWorkspace<RepoDetailView>({ op: 'repo', owner, repo }),
  )
  const sub = useWorkspace<SubscriptionView>('sub:repo:' + owner + ':' + repo, () =>
    callWorkspace<SubscriptionView>({
      op: 'subscription',
      owner,
      repo,
      action: 'get',
    }),
  )
  const issues = useWorkspace<{ items: Array<{ state: string }> }>(
    'issues:' + owner + ':' + repo,
    () =>
      callWorkspace<{ items: Array<{ state: string }> }>({
        op: 'issue',
        owner,
        repo,
        action: 'list',
      }),
  )
  const discussions = useWorkspace<{ items: Array<unknown> }>(
    'discussions:' + owner + ':' + repo,
    () =>
      callWorkspace<{ items: Array<unknown> }>({ op: 'discussion', owner, repo, action: 'list' }),
  )
  const projects = useWorkspace<{ projects: Array<unknown> }>(
    'repoProjects:' + owner + ':' + repo,
    () => callWorkspace<{ projects: Array<unknown> }>({ op: 'repoProjects', owner, repo }),
  )

  if (loading) return <p className="py-4 text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <p role="alert" className="border-y border-destructive/40 py-2.5 text-sm text-destructive">
        {error || '無法載入儲存庫。'}
      </p>
    )

  return (
    <CollaborationRepositoryOverview
      data={data}
      section={section}
      counts={{
        issues: Array.isArray(issues.data?.items)
          ? issues.data.items.filter((item) => item.state === 'open').length
          : undefined,
        discussions: Array.isArray(discussions.data?.items)
          ? discussions.data.items.length
          : undefined,
        projects: Array.isArray(projects.data?.projects)
          ? projects.data.projects.length
          : undefined,
      }}
      subscriptionSlot={
        <NotificationSubscriptionButton
          state={sub.data?.repository ?? null}
          className="h-10 w-full justify-center gap-2 sm:w-auto sm:min-w-44"
          onToggle={async (state) => {
            await callWorkspace({
              op: 'subscription',
              owner,
              repo,
              action: 'setRepository',
              state,
            })
            sub.reload()
          }}
        />
      }
      onMutate={async (payload) => {
        await callWorkspace({ op: 'repoAction', owner, repo, ...payload })
        reload()
      }}
    />
  )
}
