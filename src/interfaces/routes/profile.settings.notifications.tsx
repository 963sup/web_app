import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { identitySessionQueryOptions } from '../../modules/identity/presentation/identity-session.query-options'
import { NotificationPreferences } from '../../modules/notifications/presentation/notifications-preferences.components'
import type { PreferenceView } from '../../modules/notifications/presentation/notifications-preferences.components'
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
      {user && <Preferences key={user} user={user} />}
    </PageLayout>
  )
}
function Preferences({ user }: { user: string }) {
  const client = useQueryClient()
  const queryKey = ['workspace', 'notif-prefs', user]
  const prefs = useQuery({
    queryKey,
    queryFn: () => callWorkspace<PreferenceView>({ op: 'notification', action: 'getPreferences' }),
  })
  const save = useMutation({
    mutationFn: (preferences: Partial<PreferenceView>) =>
      callWorkspace<PreferenceView>({
        op: 'notification',
        action: 'updatePreferences',
        preferences,
      }),
    onSuccess: (updated) => client.setQueryData(queryKey, updated),
  })
  if (prefs.isError) return <p role="alert">無法載入通知設定，請稍後再試。</p>
  if (!prefs.data) return <p role="status">載入中…</p>
  return (
    <>
      <NotificationPreferences
        prefs={prefs.data}
        busy={save.isPending || prefs.isFetching}
        onChange={save.mutate}
      />
      {save.isError && <p role="alert">未能更新通知設定，請重試。</p>}
      {save.isSuccess && <p role="status">已更新通知設定</p>}
    </>
  )
}
