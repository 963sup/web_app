import { useDesktop } from './-appearance'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { CollaborationRepositoryOverview } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import type { RepoDetailView } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import {
  NotificationWatchersList,
  RepositoryWatchSettings,
} from '../../modules/notifications/presentation/notifications-inbox.components'
import type { WatchersView } from '../../modules/notifications/presentation/notifications-inbox.components'
import { callWorkspace, postIdentity } from '../web/workspace-api'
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
  const { data, loading, error, reload } = useWorkspace<RepoDetailView>(
    'repo:' + owner + ':' + repo,
    () => callWorkspace<RepoDetailView>({ op: 'repo', owner, repo }),
  )
  const watchers = useWorkspace<WatchersView>(
    'watchers:' + owner + ':' + repo,
    () =>
      callWorkspace<WatchersView>({
        op: 'subscription',
        owner,
        repo,
        action: 'watchers',
      }),
    desktop && section === 'watchers',
  )

  if (loading) return <p className="py-4 text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return (
      <p role="alert" className="border-y border-destructive/40 py-2.5 text-sm text-destructive">
        {error || '無法載入儲存庫。'}
      </p>
    )

  if (desktop && section === 'watchers') {
    return (
      <div className="grid gap-5">
        <header className="flex min-h-11 items-center gap-2 border-b border-border pb-2.5">
          <Button
            variant="ghost"
            size="icon"
            nativeButton={false}
            role="link"
            aria-label="返回儲存庫"
            className="size-11"
            render={<Link to="/$owner/$repo" params={{ owner, repo }} />}
          >
            <Icon name="arrow-left" className="size-5" />
          </Button>
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">
              {data.ownerHandle}/{data.name}
            </p>
            <h1 className="text-xl font-semibold tracking-tight">追蹤通知者</h1>
          </div>
        </header>
        {watchers.loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">載入中…</p>
        ) : watchers.error || !watchers.data ? (
          <p
            role="alert"
            className="border-y border-destructive/40 py-2.5 text-sm text-destructive"
          >
            {watchers.error || '無法載入追蹤通知清單。'}
          </p>
        ) : (
          <NotificationWatchersList items={watchers.data.items} />
        )}
      </div>
    )
  }

  return (
    <CollaborationRepositoryOverview
      key={data.repositoryId + ':' + data.revision + ':' + section}
      data={data}
      section={section === 'watchers' ? null : section}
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
