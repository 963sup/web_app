import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { identitySessionQueryOptions } from '../../modules/identity/presentation/identity-session.query-options'
import { Preferences } from '../../modules/notifications/presentation/notifications-preferences.components'
import { sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/profile/settings/notifications')({ component: Settings })
function Settings() {
  const session = useQuery(identitySessionQueryOptions(() => sendIdentity('current')))
  const user = session.data?.userId
  return (
    <PageLayout
      crumbs={[
        { label: '我的', to: '/profile' },
        { label: '設定', to: '/profile/settings' },
        { label: '通知設定' },
      ]}
      loading={session.isPending}
      error={!user && !session.isPending ? '請先登入以管理通知。' : undefined}
    >
      {user && (
        <Preferences
          key={user}
          user={user}
          load={() => callWorkspace({ op: 'notification', action: 'getPreferences' })}
          update={(preferences) =>
            callWorkspace({ op: 'notification', action: 'updatePreferences', preferences })
          }
        />
      )}
    </PageLayout>
  )
}
