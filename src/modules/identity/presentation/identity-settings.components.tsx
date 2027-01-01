import { Link } from '@tanstack/react-router'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'

const items = [
  ['/profile/settings/account', '帳號', '設定或變更個人代號', 'user'],
  ['/profile/settings/security', '帳號安全', '管理登入方式或登出裝置', 'settings'],
  ['/profile/settings/notifications', '通知設定', '選擇通知管道與接收內容', 'bell'],
  ['/profile/settings/appearance', '外觀與偏好', '設定這台裝置的主題與動態效果', 'globe'],
] as const

/** Navigation menu for personal account, security, notification, and appearance settings. */
export function IdentitySettingsMenu() {
  return (
    <nav
      aria-label="個人設定"
      className="mx-auto w-full max-w-2xl divide-y overflow-hidden rounded-xl border bg-card"
    >
      <h1 className="px-4 py-3 text-lg font-semibold">個人設定</h1>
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
  )
}
