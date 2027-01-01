import { ApprovalQueue } from '../../modules/my-work/ui'
import { NotificationsInbox, useInbox } from '../../modules/notifications/ui'
import type { InboxFilter } from '../../modules/notifications/ui'
import { identitySessionQueryOptions } from '../../modules/identity/ui'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useQuery } from '@tanstack/react-query'
import { sendIdentity } from '../web/identity-login'
import { useInvalidateWorkspace } from './-workspace'

export const Route = createFileRoute('/notifications')({
  validateSearch: (
    s: Record<string, unknown>,
  ): { filter?: InboxFilter; term?: string; cursor?: string } => ({
    cursor:
      typeof s.cursor === 'string' && /^\d{1,16}:[a-f0-9-]{36}$/.test(s.cursor)
        ? s.cursor
        : undefined,
    filter:
      s.filter === 'focused' || s.filter === 'all' || s.filter === 'saved' || s.filter === 'done'
        ? s.filter
        : undefined,
    term: typeof s.term === 'string' && s.term.trim() ? s.term.trim().slice(0, 80) : undefined,
  }),
  component: NotificationsPage,
})
function NotificationsPage() {
  const session = useQuery(identitySessionQueryOptions(() => sendIdentity('current')))
  const user = session.data?.userId
  const { cursor, filter = 'unread', term = '' } = Route.useSearch()
  const navigate = useNavigate({ from: '/notifications' })
  const invalidate = useInvalidateWorkspace()
  const inbox = useInbox(user, cursor, filter, term, callWorkspace)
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
      {!cursor && !term && (filter === 'unread' || filter === 'all') && (
        <ApprovalQueue tasks={inbox.data?.approvals} />
      )}
      {inbox.data && (
        <NotificationsInbox
          key={JSON.stringify([user, filter, term, cursor])}
          inbox={inbox.data}
          filter={filter}
          term={term}
          onFilterChange={(v, t = term) =>
            void navigate({
              search: { filter: v === 'unread' ? undefined : v, term: t || undefined },
            })
          }
          onMutate={async (payload) => {
            await inbox.mutate(payload)
            invalidate('home')
          }}
        />
      )}
      {!cursor && !term && (filter === 'unread' || filter === 'all') && (
        <ApprovalQueue tasks={inbox.data?.approvals} />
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
