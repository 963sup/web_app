import { Link, createFileRoute } from '@tanstack/react-router'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/profile/settings/')({ component: Settings })
const items = [
  ['/profile/settings/account', '帳號', '設定或變更個人代號', 'user'],
  ['/profile/settings/security', '帳號安全', '登入方式、裝置、登出', 'settings'],
  ['/profile/settings/notifications', '通知設定', '接收管道、通知篩選', 'bell'],
  ['/profile/settings/appearance', '外觀與偏好', '顯示模式、減少動態效果', 'globe'],
] as const
function Settings() {
  return (
    <PageLayout crumbs={[{ label: '我的', to: '/profile' }, { label: '設定' }]}>
      <nav
        aria-label="個人設定"
        className="mx-auto w-full max-w-2xl divide-y overflow-hidden rounded-xl border bg-card"
      >
        {items.map(([to, title, subtitle, icon]) => (
          <Link
            key={to}
            to={to}
            className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted"
          >
            <IconTile name={icon} tone="blue" />
            <span className="grid flex-1 gap-1">
              <strong className="text-sm">{title}</strong>
              <span className="text-xs text-muted-foreground">{subtitle}</span>
            </span>
            <Icon name="chevron-right" className="size-4" />
          </Link>
        ))}
      </nav>
    </PageLayout>
  )
}
