import { createFileRoute } from '@tanstack/react-router'
import { IdentitySettingsMenu } from '../../modules/identity/presentation/identity-settings.components'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/profile/settings/')({ component: Settings })

function Settings() {
  return (
    <PageLayout crumbs={[{ label: '我的', to: '/profile' }, { label: '設定' }]}>
      <IdentitySettingsMenu />
    </PageLayout>
  )
}
