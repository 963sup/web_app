import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { NotificationsInbox } from '../../modules/notifications/presentation/notifications-inbox.components'
import type {
  InboxFilter,
  InboxView,
  PreferenceView,
} from '../../modules/notifications/presentation/notifications-inbox.components'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { identitySessionQueryOptions } from '../../modules/identity/presentation/identity-session.query-options'
import { sendIdentity } from '../web/identity-login'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'

export const Route = createFileRoute('/notifications')({
  validateSearch: (
    s: Record<string, unknown>,
  ): { filter?: InboxFilter; term?: string; page?: number } => ({
    page:
      typeof s.page === 'number' &&
      Number.isSafeInteger(s.page) &&
      s.page > 1 &&
      s.page <= Number.MAX_SAFE_INTEGER / 100
        ? s.page
        : undefined,
    filter:
      s.filter === 'all' || s.filter === 'saved' || s.filter === 'done' ? s.filter : undefined,
    term: typeof s.term === 'string' && s.term.trim() ? s.term.trim().slice(0, 80) : undefined,
  }),
  component: NotificationsPage,
})
function NotificationsPage() {
  const session = useQuery(identitySessionQueryOptions(() => sendIdentity('current')))
  const user = session.data?.userId
  const { page = 1, filter = 'unread', term = '' } = Route.useSearch()
  const navigate = useNavigate({ from: '/notifications' })
  const client = useQueryClient()
  const invalidate = useInvalidateWorkspace()
  const inbox = useWorkspace<InboxView>(
    'inbox:' + user + ':' + page + ':' + filter + ':' + encodeURIComponent(term),
    () =>
      callWorkspace({
        op: 'notification',
        action: 'list',
        view: filter,
        page,
        term,
        unreadOnly: filter === 'unread',
      }),
    Boolean(user),
  )
  const prefs = useWorkspace<PreferenceView>(
    'notif-prefs:' + user,
    () => callWorkspace<PreferenceView>({ op: 'notification', action: 'getPreferences' }),
    Boolean(user),
  )

  if (!user)
    return (
      <PageLayout
        crumbs={[{ label: '收件匣' }]}
        loading={session.isPending}
        error={session.isPending ? undefined : '請先登入以查看通知。'}
      />
    )
  return (
    <PageLayout crumbs={[{ label: '收件匣' }]} loading={inbox.loading} error={inbox.error}>
      {inbox.data && (
        <NotificationsInbox
          key={JSON.stringify([user, filter, term, page])}
          inbox={inbox.data}
          prefs={prefs.data}
          filter={filter}
          term={term}
          onFilterChange={(v, t = term) =>
            void navigate({
              search: { filter: v === 'unread' ? undefined : v, term: t || undefined },
            })
          }
          onMutate={async (payload) => {
            await callWorkspace({ op: 'notification', ...payload })
            await client.invalidateQueries({ queryKey: ['workspace', 'inbox', user] })
            invalidate('home')
            if (payload.action === 'updatePreferences') prefs.reload()
          }}
        />
      )}
      {inbox.data && (page > 1 || inbox.data.hasMore) && (
        <nav aria-label="收件匣分頁" className="flex items-center justify-between text-sm">
          {page > 1 && (
            <Link className="p-3" to="/notifications" search={{ filter, term, page: page - 1 }}>
              上一頁
            </Link>
          )}
          <span>第 {page} 頁</span>
          {inbox.data.hasMore && (
            <Link className="p-3" to="/notifications" search={{ filter, term, page: page + 1 }}>
              下一頁
            </Link>
          )}
        </nav>
      )}
    </PageLayout>
  )
}
