import { readMethods, readSessions, readSignOut } from '../application/identity-governance.dtos'
import type { SecurityRow } from '../application/identity-governance.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { useEffect, useState } from 'react'

type SecurityPost = (operation: {
  op: 'methods' | 'sessions' | 'logoutAll' | 'end' | 'unlink'
  id?: string
}) => Promise<unknown>
/** Account sessions and bound login methods for `/profile/settings/security`. */
export function AccountSecurityPanel({ userId, post }: { userId: string; post: SecurityPost }) {
  const [tab, setTab] = useState<'methods' | 'sessions'>('methods')
  const [rows, setRows] = useState<Array<SecurityRow>>([])
  const [pendingConfirm, setPendingConfirm] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function run(
    view: 'methods' | 'sessions',
    change?: { op: 'logoutAll' | 'end' | 'unlink'; id: string },
  ) {
    setBusy(true)
    setNote('')
    setPendingConfirm(null)
    try {
      if (change) {
        const result = await post(change)
        if (!readSignOut(result)) throw Error('Invalid result')
        if (result.signedOut) {
          window.location.reload()
          return
        }
        setNote('已完成')
      }
      const page = await post({ op: view })
      if (!(
        (view === 'methods' && readMethods(page)) ||
        (view === 'sessions' && readSessions(page))
      ))
        throw Error('Invalid security response')
      setRows(page)
      setTab(view)
    } catch {
      setNote('操作未完成。請確認權限與登入時效。')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void run('methods')
  }, [])

  function act(op: 'logoutAll' | 'end' | 'unlink', r?: SecurityRow) {
    void run(tab, { op, id: r?.id ?? '' })
  }

  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="安全性分頁" className="flex items-center gap-1 rounded-lg bg-muted/60 p-1">
          {(['sessions', 'methods'] as const).map((t) => (
            <Button
              type="button"
              size="sm"
              variant={tab === t ? 'default' : 'ghost'}
              key={t}
              className="whitespace-nowrap"
              onClick={() => void run(t)}
            >
              {t === 'sessions' ? '登入紀錄' : '管理登入方式'}
            </Button>
          ))}
        </nav>
        {tab === 'sessions' &&
          (pendingConfirm === 'logoutAll' ? (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => act('logoutAll')}
              >
                確認登出全部
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPendingConfirm(null)}
              >
                取消
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => setPendingConfirm('logoutAll')}
            >
              登出所有裝置
            </Button>
          ))}
      </div>

      {tab === 'methods' && (
        <p className="text-xs text-muted-foreground">
          解除綁定需在登入後五分鐘內完成，至少保留一種登入方式。
        </p>
      )}

      {rows.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {rows.map((r) => {
            const unlinkKey = 'unlink:' + r.id
            return (
              <div
                key={r.id}
                className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
              >
                {'issued' in r ? (
                  <>
                    <span className="text-xs tabular-nums">
                      {r.current ? '目前裝置' : '其他工作階段'} ·{' '}
                      {new Date(r.issued).toLocaleString()}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => act('end', r)}
                    >
                      登出此裝置
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="text-xs tabular-nums">
                      {r.provider} · {new Date(r.boundAt).toLocaleString()}
                    </span>
                    {pendingConfirm === unlinkKey ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => act('unlink', r)}
                        >
                          確認解除並登出
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPendingConfirm(null)}
                        >
                          取消
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={rows.length === 1}
                        onClick={() => setPendingConfirm(unlinkKey)}
                      >
                        解除綁定
                      </Button>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        !busy && <p className="text-sm text-muted-foreground">目前沒有資料。</p>
      )}

      {(busy || note) && (
        <p role="status" className="text-xs text-muted-foreground">
          {busy ? '處理中…' : note}
        </p>
      )}

      <details className="border-t border-border pt-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">帳號識別資訊</summary>
        <p className="mt-1 font-mono break-all">{userId}</p>
      </details>
    </fieldset>
  )
}
