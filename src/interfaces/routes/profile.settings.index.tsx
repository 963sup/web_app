import { IdentitySettingsMenu } from '../../modules/identity/ui'
import { createFileRoute } from '@tanstack/react-router'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/profile/settings/')({ component: Settings })

function Settings() {
  return (
    <PageLayout crumbs={[{ label: '我的', to: '/profile' }, { label: '設定' }]}>
      <IdentitySettingsMenu />
    </PageLayout>
  )
}
