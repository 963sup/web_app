import { PolicyEditor } from '../../modules/attendance/presentation/attendance-panel.components'
import { useDesktop } from './-appearance'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { CollaborationRepositoryOverview } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import {
  NotificationWatchersView,
  RepositoryWatchSettings,
} from '../../modules/notifications/presentation/notifications-inbox.components'
import { LoadError } from '../shadcn/load-error'
import { callWorkspace, postIdentity, sendWorkforce } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

type RepoSection = 'access' | 'settings' | 'watchers'

export const Route = createFileRoute('/$owner/$repo/')({
  validateSearch: (search: Record<string, unknown>): { section?: RepoSection } =>
    search.section === 'access' || search.section === 'settings' || search.section === 'watchers'
      ? { section: search.section }
      : {},
  component: RepoIndexPage,
})

function RepoIndexPage() {
  const desktop = useDesktop()
  const { owner, repo } = Route.useParams()
  const { section = null } = Route.useSearch()
  const router = useRouter()
  const { data, loading, error, reload } = useWorkspace('repo:' + owner + ':' + repo, () =>
    callWorkspace({ op: 'repo', owner, repo }),
  )
  const watchers = useWorkspace(
    'watchers:' + owner + ':' + repo,
    () => callWorkspace({ op: 'subscription', owner, repo, action: 'watchers' }),
    desktop && section === 'watchers',
  )

  if (loading) return <p className="py-4 text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return <LoadError message={error || '無法載入儲存庫。'} actionLabel="重試" onAction={reload} />

  if (desktop && section === 'watchers') {
    return (
      <NotificationWatchersView
        owner={owner}
        repo={repo}
        ownerHandle={data.ownerHandle}
        name={data.name}
        items={watchers.data?.items}
        loading={watchers.loading}
        error={watchers.error}
        onRetry={watchers.reload}
      />
    )
  }

  return (
    <CollaborationRepositoryOverview
      key={data.repositoryId + ':' + data.revision + ':' + section}
      data={data}
      section={section === 'watchers' ? null : section}
      workplaceSlot={
        section === 'settings' &&
        data.canConfigureLocation && (
          <PolicyEditor
            organizationId={data.ownerHandle}
            repositoryName={data.name}
            loadPolicy={(repositoryName) =>
              sendWorkforce({
                action: 'locationPolicy',
                organizationId: data.ownerHandle,
                repositoryName,
              })
            }
            configurePolicy={(repositoryName, policy) =>
              sendWorkforce({
                action: 'configureLocationPolicy',
                organizationId: data.ownerHandle,
                repositoryName,
                policy,
              })
            }
            resolveAddress={(repositoryName, address) =>
              sendWorkforce({
                action: 'resolveWorkplace',
                organizationId: data.ownerHandle,
                repositoryName,
                address,
              })
            }
          />
        )
      }
      subscriptionSlot={
        <RepositoryWatchSettings
          state={data.subscription}
          onChange={async (state) => {
            await callWorkspace({
              op: 'subscription',
              owner,
              repo,
              action: 'setRepository',
              state,
            })
            reload()
            if (desktop) watchers.reload()
          }}
        />
      }
      onMutate={async (payload) => {
        if (payload.action === 'star') {
          await callWorkspace({ op: 'star', owner, repo, active: !data.starred })
          reload()
          return
        }
        await postIdentity({
          action: 'manage',
          operation: {
            op: 'repository',
            kind: data.ownerKind,
            ownerId: data.ownerHandle,
            name: data.name,
            ...payload,
            confirmed: true,
          },
        })
        if (payload.action === 'transfer' && typeof payload.targetOwnerId === 'string') {
          await router.navigate({
            to: '/$owner/$repo',
            params: { owner: payload.targetOwnerId, repo: data.name },
          })
          return
        }
        reload()
      }}
    />
  )
}
