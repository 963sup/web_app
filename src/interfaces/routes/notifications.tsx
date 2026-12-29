import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { NotificationsInbox } from '../../modules/notifications/presentation/notifications-inbox.components'
import type {
  InboxView,
  PreferenceView,
} from '../../modules/notifications/presentation/notifications-inbox.components'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

type InboxFilter = 'unread' | 'all'

export const Route = createFileRoute('/notifications')({
  validateSearch: (search: Record<string, unknown>): { filter?: InboxFilter } =>
    search.filter === 'all' ? { filter: 'all' } : {},
  component: NotificationsPage,
})

function NotificationsPage() {
  const { filter } = Route.useSearch()
  const navigate = useNavigate({ from: '/notifications' })
  const unreadOnly = filter !== 'all'

  const inbox = useWorkspace<InboxView>('inbox:' + String(unreadOnly), () =>
    callWorkspace<InboxView>({ op: 'notification', action: 'list', unreadOnly }),
  )
  const prefs = useWorkspace<PreferenceView>('notif-prefs', () =>
    callWorkspace<PreferenceView>({ op: 'notification', action: 'getPreferences' }),
  )

  return (
    <PageLayout crumbs={[{ label: '通知中心' }]} loading={inbox.loading} error={inbox.error}>
      {inbox.data && (
        <NotificationsInbox
          inbox={inbox.data}
          prefs={prefs.data}
          unreadOnly={unreadOnly}
          onFilterChange={(nextUnreadOnly) =>
            void navigate({
              search: nextUnreadOnly ? {} : { filter: 'all' },
              replace: true,
            })
          }
          onMutate={async (payload) => {
            await callWorkspace({ op: 'notification', ...payload })
            inbox.reload()
            prefs.reload()
          }}
        />
      )}
    </PageLayout>
  )
}
