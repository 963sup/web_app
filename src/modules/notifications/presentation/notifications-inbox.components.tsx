import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { InboxCommand } from '../application/notifications-api.dtos'
import type {
  InboxView,
  SubscriptionState,
  WatchersView,
} from '../application/notifications-workspace.dtos'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Input } from '@/interfaces/shadcn/input'
import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Icon } from '@/interfaces/shadcn/icon'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { LoadError } from '@/interfaces/shadcn/load-error'
import { formatUserLabel, userInitials } from '@/interfaces/shadcn/format'

declare module '@tanstack/react-router' {
  interface HistoryState {
    inboxRead?: { id: string; event: string }
  }
}

export type InboxFilter = 'focused' | 'unread' | 'all' | 'saved' | 'done'
export function NotificationsInbox({
  inbox,
  filter,
  term,
  onFilterChange,
  onMutate,
}: {
  inbox: InboxView
  filter: InboxFilter
  term: string
  onFilterChange: (filter: InboxFilter, term?: string) => void
  onMutate: (payload: InboxCommand) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const [selected, select] = useState<Array<string>>([])
  const [undo, setUndo] = useState<{ ids: Array<string>; action: InboxCommand['action'] } | null>(
    null,
  )
  const [pending, setPending] = useState<{
    action: InboxCommand['action']
    ids: Array<string>
  } | null>(null)
  const start = useRef<{ id: string; x: number; y: number } | null>(null)
  const rows = inbox.items
    .map((item) => {
      if (!pending?.ids.includes(item.id)) return item
      switch (pending.action) {
        case 'save':
          return { ...item, saved: true }
        case 'unsave':
          return { ...item, saved: false }
        case 'markRead':
          return { ...item, unread: false }
        case 'markUnread':
          return { ...item, unread: true }
        case 'markDone':
          return { ...item, done: true }
        default:
          return item
      }
    })
    .filter(
      (item) =>
        filter === 'done' ||
        (!item.done && (filter !== 'unread' || item.unread) && (filter !== 'saved' || item.saved)),
    )
  const targets = inbox.items.filter((x) => selected.includes(x.id) && !x.done)
  function batch(action: InboxCommand['action']) {
    const ids = targets
      .filter((x) => (action === 'save' ? !x.saved : action === 'markRead' ? x.unread : true))
      .map((x) => x.id)
    if (ids.length) void act({ action, ids })
  }
  async function act(payload: InboxCommand, revert = false) {
    if (busy) return
    if (!navigator.onLine) {
      setNote('離線中，請連線後再試。')
      return
    }
    const ids =
      payload.action === 'markAllRead' ? [] : (payload.ids ?? (payload.id ? [payload.id] : []))
    setPending({ action: payload.action, ids })
    setUndo(null)
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload)
      select([])
      const inverse: Partial<Record<InboxCommand['action'], InboxCommand['action']>> = {
        save: 'unsave',
        unsave: 'save',
        markRead: 'markUnread',
        markUnread: 'markRead',
      }
      const undoAction = inverse[payload.action]
      if (!revert && undoAction) setUndo({ ids, action: undoAction })
    } catch {
      setNote('更新通知狀態失敗。')
    } finally {
      setPending(null)
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full gap-1 rounded-xl bg-muted p-1">
          {(['focused', 'unread', 'all', 'saved', 'done'] as const).map((v) => (
            <Button
              key={v}
              type="button"
              variant={filter === v ? 'default' : 'ghost'}
              aria-pressed={filter === v}
              className="min-h-10 min-w-0 flex-1 px-1 text-xs"
              onClick={() => onFilterChange(v)}
            >
              {v === 'focused'
                ? '焦點'
                : v === 'unread'
                  ? '未讀 ' + inbox.unreadCount
                  : v === 'all'
                    ? '待處理'
                    : v === 'saved'
                      ? '稍後處理'
                      : '已完成'}
            </Button>
          ))}
        </div>
        {filter === 'focused' && (
          <p className="text-xs text-muted-foreground">
            近 30 天我建立、被指派、被提及或主動訂閱的討論串
          </p>
        )}
        <form
          role="search"
          className="flex w-full items-center gap-2 rounded-xl border bg-muted/40 pl-3 pr-1"
          onSubmit={(e) => {
            e.preventDefault()
            const value = new FormData(e.currentTarget).get('term')
            if (typeof value === 'string') onFilterChange(filter, value.trim())
          }}
        >
          <Icon name="search" className="size-4" />
          <Input
            key={term}
            name="term"
            type="search"
            aria-label="搜尋通知"
            placeholder="搜尋通知或儲存庫"
            defaultValue={term}
            maxLength={80}
            className="h-11 min-w-0 flex-1 bg-transparent"
          />
          <Button variant="ghost" type="submit">
            搜尋
          </Button>
        </form>
        {term && (
          <Button variant="ghost" onClick={() => onFilterChange(filter, '')}>
            清除搜尋
          </Button>
        )}
        {!term && (filter === 'unread' || filter === 'all') && inbox.unreadCount > 0 && (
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

      {note && (
        <p role="alert" className="text-xs text-destructive">
          {note}
        </p>
      )}

      {undo && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg bg-muted px-3 text-sm"
        >
          已更新 {undo.ids.length} 則通知
          <Button
            variant="ghost"
            onClick={() =>
              void act(
                undo.ids.length === 1 ? { action: undo.action, id: undo.ids[0] } : undo,
                true,
              )
            }
          >
            復原
          </Button>
        </div>
      )}
      {filter !== 'done' && inbox.items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              select(
                targets.length === inbox.items.length ? [] : inbox.items.map((item) => item.id),
              )
            }
          >
            {targets.length === inbox.items.length ? '取消全選' : '全選本頁'}
          </Button>
          {targets.length > 0 ? (
            <>
              <span>已選 {targets.length}</span>
              <Button
                size="sm"
                disabled={busy || !targets.some((x) => x.unread)}
                onClick={() => batch('markRead')}
              >
                批次已讀
              </Button>
              <Button
                size="sm"
                disabled={busy || !targets.some((x) => !x.saved)}
                onClick={() => batch('save')}
              >
                批次稍後處理
              </Button>
              <Button size="sm" disabled={busy} onClick={() => batch('markDone')}>
                批次完成
              </Button>
            </>
          ) : (
            <span className="text-muted-foreground">左滑切換已讀 · 右滑切換稍後處理</span>
          )}
        </div>
      )}
      {rows.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {rows.map((item) => (
            <div
              key={item.id}
              onTouchStart={(e) => {
                const t = e.touches[0]
                start.current =
                  e.touches.length === 1 ? { id: item.id, x: t.clientX, y: t.clientY } : null
              }}
              onTouchCancel={() => {
                start.current = null
              }}
              onTouchEnd={(e) => {
                const s = start.current,
                  t = e.changedTouches[0]
                start.current = null
                if (
                  !s ||
                  targets.length > 0 ||
                  item.done ||
                  busy ||
                  s.id !== item.id ||
                  Math.abs(t.clientY - s.y) > 35 ||
                  Math.abs(t.clientX - s.x) < 72
                )
                  return
                void act({
                  id: item.id,
                  action:
                    t.clientX > s.x
                      ? item.saved
                        ? 'unsave'
                        : 'save'
                      : item.unread
                        ? 'markRead'
                        : 'markUnread',
                })
              }}
              className="flex touch-pan-y min-h-15 flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <div className="grid min-w-0 flex-1 basis-full gap-1 sm:basis-0">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={
                      item.unread
                        ? 'size-2 shrink-0 rounded-full bg-primary'
                        : 'size-2 shrink-0 rounded-full bg-transparent'
                    }
                  />
                  {!item.done && (
                    <Checkbox
                      aria-label={'選取 ' + item.title}
                      disabled={busy}
                      checked={selected.includes(item.id)}
                      onCheckedChange={(checked) =>
                        select((prev) =>
                          checked ? [...prev, item.id] : prev.filter((x) => x !== item.id),
                        )
                      }
                    />
                  )}
                  <Link
                    to={
                      item.threadKind === 'issue'
                        ? '/$owner/$repo/issues/$number'
                        : '/$owner/$repo/discussions/$number'
                    }
                    state={
                      item.unread ? { inboxRead: { id: item.id, event: item.sourceEventId } } : {}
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
                  {formatUserLabel(item.ownerHandle)}/{item.repoName}#{item.threadNumber} ·{' '}
                  {item.reason} · {item.summary}
                </span>
              </div>
              {!item.done && (
                <div className="ml-auto flex flex-wrap justify-end gap-1 [&_button]:min-h-11">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void act({ action: item.saved ? 'unsave' : 'save', id: item.id })
                    }
                  >
                    {item.saved ? '取消稍後處理' : '稍後處理'}
                  </Button>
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
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">目前沒有通知。</p>
      )}
    </div>
  )
}

export function RepositoryWatchSettings({
  state,
  onChange,
}: {
  state: SubscriptionState
  onChange: (state: NonNullable<SubscriptionState>) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <div className="grid gap-1">
      <NativeSelect
        className="w-full sm:w-48 [&_select]:h-11"
        aria-label="儲存庫通知"
        disabled={busy}
        value={state ?? 'participating'}
        onChange={async (event) => {
          const next = event.currentTarget.value
          if (next !== 'watching' && next !== 'participating' && next !== 'ignored') return
          setBusy(true)
          setFailed(false)
          try {
            await onChange(next)
          } catch {
            setFailed(true)
          } finally {
            setBusy(false)
          }
        }}
      >
        <NativeSelectOption value="participating">參與及提及</NativeSelectOption>
        <NativeSelectOption value="watching">追蹤活動</NativeSelectOption>
        <NativeSelectOption value="ignored">忽略通知</NativeSelectOption>
      </NativeSelect>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          無法更新儲存庫通知，請重試。
        </p>
      )}
    </div>
  )
}

export function ThreadSubscriptionButton({
  nextThread,
  state,
  onToggle,
}: {
  state: SubscriptionState
  nextThread: 'watching' | 'ignored' | null
  onToggle: (nextState: 'watching' | 'ignored') => Promise<void>
}) {
  const [busy, setBusy] = useState(false)

  return (
    <Button
      type="button"
      size="sm"
      variant={state === 'watching' ? 'secondary' : 'outline'}
      disabled={busy || !nextThread}
      onClick={async () => {
        if (!nextThread) return
        setBusy(true)
        try {
          await onToggle(nextThread)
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

function NotificationWatchersList({ items }: { items: WatchersView['items'] }) {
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
          {idx > 0 && <Separator inset />}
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

/** Full repository watchers sub-view owned by Notifications presentation. */
export function NotificationWatchersView({
  owner,
  repo,
  ownerHandle,
  name,
  items,
  loading,
  error,
  onRetry,
}: {
  owner: string
  repo: string
  ownerHandle: string
  name: string
  items?: WatchersView['items']
  loading: boolean
  error: string
  onRetry: () => void
}) {
  return (
    <div className="grid gap-5">
      <header className="flex min-h-11 items-center gap-2 border-b border-border pb-2.5">
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          role="link"
          aria-label="返回儲存庫"
          className="size-11"
          render={<Link to="/$owner/$repo" params={{ owner, repo }} />}
        >
          <Icon name="arrow-left" className="size-5" />
        </Button>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">
            {ownerHandle}/{name}
          </p>
          <h1 className="text-xl font-semibold tracking-tight">追蹤通知者</h1>
        </div>
      </header>
      {loading ? (
        <p className="py-6 text-center text-sm text-muted-foreground">載入中…</p>
      ) : error || !items ? (
        <LoadError
          message={error || '無法載入追蹤通知清單。'}
          actionLabel="重試"
          onAction={onRetry}
        />
      ) : (
        <NotificationWatchersList items={items} />
      )}
    </div>
  )
}

type ListInbox = {
  op: 'notification'
  action: 'list'
  view: InboxFilter
  cursor?: string
  term: string
  unreadOnly: boolean
}
export function useInbox(
  user: string | undefined,
  cursor: string | undefined,
  filter: InboxFilter,
  term: string,
  send: ((request: ListInbox) => Promise<InboxView>) &
    ((request: InboxCommand & { op: 'notification' }) => Promise<unknown>),
) {
  const client = useQueryClient()
  const scope = ['workspace', 'inbox', user]
  const query = useQuery({
    queryKey: [...scope, cursor ?? '', filter, encodeURIComponent(term)],
    enabled: Boolean(user) && typeof window !== 'undefined',
    queryFn: () =>
      send({
        op: 'notification',
        action: 'list',
        view: filter,
        cursor,
        term,
        unreadOnly: filter === 'unread',
      }),
  })
  return {
    data: query.data,
    loading: query.isPending,
    error: query.isError ? '無法載入收件匣，請稍後再試。' : '',
    mutate: async (payload: InboxCommand) => {
      await send({ op: 'notification', ...payload })
      await client.invalidateQueries({ queryKey: scope })
    },
  }
}
