import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { NotificationsInbox } from '../../modules/notifications/presentation/notifications-inbox.components'
import type {
  InboxView,
  PreferenceView,
} from '../../modules/notifications/presentation/notifications-inbox.components'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/notifications')({ component: NotificationsPage })

function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(true)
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
          onFilterChange={setUnreadOnly}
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
