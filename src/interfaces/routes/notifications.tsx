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
  ): { filter?: InboxFilter; term?: string; cursor?: string } => ({
    cursor:
      typeof s.cursor === 'string' && /^\d{1,16}:[a-f0-9-]{36}$/.test(s.cursor)
        ? s.cursor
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
  const { cursor, filter = 'unread', term = '' } = Route.useSearch()
  const navigate = useNavigate({ from: '/notifications' })
  const client = useQueryClient()
  const invalidate = useInvalidateWorkspace()
  const inbox = useWorkspace<InboxView>(
    'inbox:' + user + ':' + (cursor ?? '') + ':' + filter + ':' + encodeURIComponent(term),
    () =>
      callWorkspace({
        op: 'notification',
        action: 'list',
        view: filter,
        cursor,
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
          key={JSON.stringify([user, filter, term, cursor])}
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
      {inbox.data && (cursor || inbox.data.nextCursor) && (
        <nav aria-label="收件匣分頁" className="flex items-center justify-between text-sm">
          {cursor && (
            <Link className="p-3" to="/notifications" search={{ filter, term }}>
              返回第一頁
            </Link>
          )}
          {inbox.data.nextCursor && (
            <Link
              className="p-3"
              to="/notifications"
              search={{ filter, term, cursor: inbox.data.nextCursor }}
            >
              下一頁
            </Link>
          )}
        </nav>
      )}
    </PageLayout>
  )
}
