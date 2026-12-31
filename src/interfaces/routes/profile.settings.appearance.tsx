import { createFileRoute } from '@tanstack/react-router'
import { AppearanceSettings } from '../../modules/identity/presentation/identity-appearance.components'
import { PageLayout } from './-shell'
import { useAppearance } from './-appearance'

export const Route = createFileRoute('/profile/settings/appearance')({ component: Appearance })

function Appearance() {
  const { mode, reduced, update } = useAppearance()
  return (
    <PageLayout
      crumbs={[
        { label: '我的', to: '/profile' },
        { label: '設定', to: '/profile/settings' },
      ]}
    >
      <AppearanceSettings mode={mode} reduced={reduced} onUpdate={update} />
    </PageLayout>
  )
}
