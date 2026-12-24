import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'
import { Shell } from '../features/workspace/shell'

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

type InboxView = {
  unreadCount: number
  items: Array<InboxItem>
}

type PreferenceView = {
  webEnabled: boolean
  lineEnabled: boolean
  telegramEnabled: boolean
  participatingOnly: boolean
  muteSelf: boolean
  quietHoursStart: number | null
  quietHoursEnd: number | null
}

export const Route = createFileRoute('/notifications')({ component: NotificationsPage })

function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(true)
  const inbox = useWorkspace<InboxView>('inbox:' + String(unreadOnly), () =>
    callWorkspace<InboxView>({ op: 'notification', action: 'list', unreadOnly }),
  )
  const prefs = useWorkspace<PreferenceView>('notif-prefs', () =>
    callWorkspace<PreferenceView>({ op: 'notification', action: 'getPreferences' }),
  )
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function act(payload: Record<string, unknown>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace({ op: 'notification', ...payload })
      inbox.reload()
      prefs.reload()
    } catch {
      setNote('更新通知狀態失敗。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell crumbs={[{ label: '通知中心' }]} loading={inbox.loading} error={inbox.error}>
      {inbox.data && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={() => setUnreadOnly(true)}
                className={
                  unreadOnly
                    ? 'rounded bg-slate-700 px-3 py-1 text-white'
                    : 'rounded border border-slate-800 px-3 py-1 text-slate-400'
                }
              >
                未讀 ({inbox.data.unreadCount})
              </button>
              <button
                onClick={() => setUnreadOnly(false)}
                className={
                  !unreadOnly
                    ? 'rounded bg-slate-700 px-3 py-1 text-white'
                    : 'rounded border border-slate-800 px-3 py-1 text-slate-400'
                }
              >
                全部
              </button>
            </div>
            {inbox.data.unreadCount > 0 && (
              <button
                disabled={busy}
                onClick={() => void act({ action: 'markAllRead' })}
                className="rounded border border-slate-700 bg-slate-900 px-3 py-1 text-xs hover:bg-slate-800"
              >
                全部標為已讀
              </button>
            )}
          </div>

          {prefs.data && (
            <details className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-slate-300">
                通知與通道偏好
              </summary>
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
                  <label key={field} className="flex items-center gap-1.5 text-slate-200">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={prefs.data?.[field] ?? false}
                      onChange={(e) =>
                        void act({
                          action: 'updatePreferences',
                          preferences: { [field]: e.target.checked },
                        })
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            </details>
          )}

          {note && <p className="text-xs text-amber-300">{note}</p>}

          <div className="grid gap-2">
            {inbox.data.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-sm"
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
                        ? 'font-semibold text-white hover:underline'
                        : 'text-slate-300 hover:underline'
                    }
                  >
                    {item.ownerHandle}/{item.repoName}#{item.threadNumber} · {item.title}
                  </Link>
                  <span className="text-xs text-slate-400">
                    [{item.reason}] {item.summary}
                  </span>
                </div>
                <div className="flex gap-1.5 text-xs">
                  <button
                    disabled={busy}
                    onClick={() =>
                      void act({ action: item.unread ? 'markRead' : 'markUnread', id: item.id })
                    }
                    className="rounded border border-slate-700 px-2 py-1 text-slate-300 hover:bg-slate-800"
                  >
                    {item.unread ? '已讀' : '標為未讀'}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void act({ action: 'markDone', id: item.id })}
                    className="rounded border border-slate-700 px-2 py-1 text-slate-300 hover:bg-slate-800"
                  >
                    完成
                  </button>
                </div>
              </div>
            ))}
            {!inbox.data.items.length && <p className="text-sm text-slate-500">目前沒有通知。</p>}
          </div>
        </div>
      )}
    </Shell>
  )
}
