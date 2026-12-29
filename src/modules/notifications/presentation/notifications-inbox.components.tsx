import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Icon } from '@/interfaces/shadcn/icon'
import { Label } from '@/interfaces/shadcn/label'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { formatUserLabel, userInitials } from '@/interfaces/shadcn/format'

type InboxItem = {
  id: string
  reason: string
  threadKind: 'issue' | 'discussion'
  ownerHandle: string
  repoName: string
  threadNumber: number
  title: string
  summary: string
  unread: boolean
  done: boolean
  updatedAt: number
  deepLinkPath: string
}

export type InboxView = {
  unreadCount: number
  items: Array<InboxItem>
}

export type PreferenceView = {
  webEnabled: boolean
  lineEnabled: boolean
  telegramEnabled: boolean
  participatingOnly: boolean
  muteSelf: boolean
  quietHoursStart: number | null
  quietHoursEnd: number | null
}

export type SubscriptionState = 'watching' | 'participating' | 'ignored' | null

export type SubscriptionView = {
  repository: SubscriptionState
  thread: SubscriptionState
}

export type WatchersView = {
  count: number
  items: Array<{
    accountId: string
    handle: string
    updatedAt: number
  }>
}

export function NotificationsInbox({
  inbox,
  prefs,
  unreadOnly,
  onFilterChange,
  onMutate,
}: {
  inbox: InboxView
  prefs: PreferenceView | null
  unreadOnly: boolean
  onFilterChange: (unreadOnly: boolean) => void
  onMutate: (payload: Record<string, unknown>) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function act(payload: Record<string, unknown>) {
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload)
    } catch {
      setNote('更新通知狀態失敗。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-1">
          <Button
            type="button"
            size="sm"
            variant={unreadOnly ? 'default' : 'ghost'}
            className="tabular-nums"
            onClick={() => onFilterChange(true)}
          >
            未讀 ({inbox.unreadCount})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={!unreadOnly ? 'default' : 'ghost'}
            onClick={() => onFilterChange(false)}
          >
            全部
          </Button>
        </div>
        {inbox.unreadCount > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void act({ action: 'markAllRead' })}
          >
            全部標為已讀
          </Button>
        )}
      </div>

      {prefs && (
        <details className="border-y border-border py-2.5 text-xs">
          <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">
            通知偏好
          </summary>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2.5">
            {(
              [
                ['webEnabled', '站內收件匣'],
                ['lineEnabled', 'LINE 推播'],
                ['telegramEnabled', 'Telegram 推播'],
                ['participatingOnly', '僅接收參與通知'],
                ['muteSelf', '略過本人操作'],
              ] as const
            ).map(([field, label]) => (
              <Label key={field} className="flex items-center gap-1.5 text-foreground">
                <Checkbox
                  disabled={busy}
                  checked={prefs[field]}
                  onCheckedChange={(checked) =>
                    void act({
                      action: 'updatePreferences',
                      preferences: { [field]: checked },
                    })
                  }
                />
                {label}
              </Label>
            ))}
          </div>
        </details>
      )}

      {note && (
        <p role="alert" className="text-xs text-destructive">
          {note}
        </p>
      )}

      {inbox.items.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {inbox.items.map((item) => (
            <div
              key={item.id}
              className="flex min-h-15 flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <div className="grid min-w-0 flex-1 gap-0.5">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={
                      item.unread
                        ? 'size-2 shrink-0 rounded-full bg-primary'
                        : 'size-2 shrink-0 rounded-full bg-transparent'
                    }
                  />
                  <Link
                    to={
                      item.threadKind === 'issue'
                        ? '/$owner/$repo/issues/$number'
                        : '/$owner/$repo/discussions/$number'
                    }
                    params={{
                      owner: item.ownerHandle,
                      repo: item.repoName,
                      number: String(item.threadNumber),
                    }}
                    className={
                      item.unread
                        ? 'min-w-0 truncate font-semibold text-foreground hover:underline'
                        : 'min-w-0 truncate text-muted-foreground hover:text-foreground hover:underline'
                    }
                  >
                    {item.title}
                  </Link>
                </div>
                <span className="truncate pl-4 text-xs text-muted-foreground">
                  {item.ownerHandle}/{item.repoName}#{item.threadNumber} · {item.reason} ·{' '}
                  {item.summary}
                </span>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    void act({ action: item.unread ? 'markRead' : 'markUnread', id: item.id })
                  }
                >
                  {item.unread ? '已讀' : '標為未讀'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void act({ action: 'markDone', id: item.id })}
                >
                  完成
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">目前沒有通知。</p>
      )}
    </div>
  )
}

export function NotificationSubscriptionButton({
  state,
  onToggle,
  className,
}: {
  state: SubscriptionState
  onToggle: (nextState: 'watching' | 'ignored') => Promise<void>
  className?: string
}) {
  const [busy, setBusy] = useState(false)

  return (
    <Button
      type="button"
      size="sm"
      variant={state === 'watching' ? 'secondary' : 'outline'}
      disabled={busy}
      className={className}
      onClick={async () => {
        setBusy(true)
        try {
          await onToggle(state === 'watching' ? 'ignored' : 'watching')
        } finally {
          setBusy(false)
        }
      }}
    >
      <Icon name="bell" className="size-4" />
      <span>
        {state === 'watching' ? '訂閱通知中' : state === 'ignored' ? '已靜音' : '訂閱通知'}
      </span>
    </Button>
  )
}

export function NotificationWatchersList({ items }: { items: WatchersView['items'] }) {
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">目前尚無追蹤通知者。</p>
  }

  return (
    <section
      aria-label="追蹤通知清單"
      className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border"
    >
      {items.map((item, idx) => (
        <div key={item.accountId}>
          {idx > 0 && <Separator className="ml-16" />}
          <Link
            to="/$owner"
            params={{ owner: item.handle }}
            className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50"
          >
            <Avatar className="size-10 shrink-0">
              <AvatarFallback className="text-xs font-semibold">
                {userInitials(item.handle)}
              </AvatarFallback>
            </Avatar>
            <span className="truncate text-sm font-medium text-foreground">
              {formatUserLabel(item.handle)}
            </span>
          </Link>
        </div>
      ))}
    </section>
  )
}
