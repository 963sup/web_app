import { Button } from '@/interfaces/shadcn/button'
import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Label } from '@/interfaces/shadcn/label'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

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
        <div className="flex items-center gap-2 text-xs">
          <Button
            type="button"
            onClick={() => onFilterChange(true)}
            className={
              unreadOnly
                ? 'rounded bg-secondary px-3 py-1 text-foreground'
                : 'rounded border border-border px-3 py-1 text-muted-foreground'
            }
          >
            未讀 ({inbox.unreadCount})
          </Button>
          <Button
            type="button"
            onClick={() => onFilterChange(false)}
            className={
              !unreadOnly
                ? 'rounded bg-secondary px-3 py-1 text-foreground'
                : 'rounded border border-border px-3 py-1 text-muted-foreground'
            }
          >
            全部
          </Button>
        </div>
        {inbox.unreadCount > 0 && (
          <Button
            type="button"
            disabled={busy}
            onClick={() => void act({ action: 'markAllRead' })}
            className="rounded border border-border bg-card px-3 py-1 text-xs hover:bg-muted"
          >
            全部標為已讀
          </Button>
        )}
      </div>

      {prefs && (
        <details className="rounded-xl border border-border bg-card/60 p-3 text-xs">
          <summary className="cursor-pointer font-medium text-foreground">通知與通道偏好</summary>
          <div className="mt-3 flex flex-wrap gap-3">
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

      {note && <p className="text-xs text-amber-300">{note}</p>}

      <div className="grid gap-2">
        {inbox.items.map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 text-sm"
          >
            <div className="grid gap-0.5">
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
                    ? 'font-semibold text-foreground hover:underline'
                    : 'text-foreground hover:underline'
                }
              >
                {item.ownerHandle}/{item.repoName}#{item.threadNumber} · {item.title}
              </Link>
              <span className="text-xs text-muted-foreground">
                [{item.reason}] {item.summary}
              </span>
            </div>
            <div className="flex gap-1.5 text-xs">
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  void act({ action: item.unread ? 'markRead' : 'markUnread', id: item.id })
                }
                className="rounded border border-border px-2 py-1 text-foreground hover:bg-muted"
              >
                {item.unread ? '已讀' : '標為未讀'}
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() => void act({ action: 'markDone', id: item.id })}
                className="rounded border border-border px-2 py-1 text-foreground hover:bg-muted"
              >
                完成
              </Button>
            </div>
          </div>
        ))}
        {!inbox.items.length && <p className="text-sm text-muted-foreground">目前沒有通知。</p>}
      </div>
    </div>
  )
}

export function NotificationSubscriptionButton({
  state,
  onToggle,
}: {
  state: SubscriptionState
  onToggle: (nextState: 'watching' | 'ignored') => Promise<void>
}) {
  const [busy, setBusy] = useState(false)

  return (
    <Button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await onToggle(state === 'watching' ? 'ignored' : 'watching')
        } finally {
          setBusy(false)
        }
      }}
      className="rounded border border-border bg-card px-3 py-1.5 text-xs hover:bg-muted"
    >
      {state === 'watching' ? '通知：訂閱中' : state === 'ignored' ? '通知：已靜音' : '訂閱通知'}
    </Button>
  )
}
