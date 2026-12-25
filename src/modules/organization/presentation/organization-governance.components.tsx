import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Teams } from './organization-teams.components'

export type GovernancePost = (operation: Record<string, string | number>) => Promise<any>

const tabs = {
  mine: '我的組織',
  inbox: '收到的邀請',
  sessions: '登入紀錄',
  methods: '管理登入方式',
  members: '組織成員',
  sent: '已送出邀請',
}
type Tab = keyof typeof tabs
type Row = {
  org: string
  userId: string
  role: string
  id?: string
  target?: string
  status: string
  issued: number
  current: boolean
  expires: number
  provider: string
  boundAt: number
}
function field(data: FormData, key: string) {
  const value = data.get(key)
  return typeof value === 'string' ? value.trim() : ''
}
export function OrganizationGovernancePanel({
  userId,
  renderModules,
  security = false,
  post,
}: {
  userId: string
  security?: boolean
  post: GovernancePost
  renderModules: (ctx: {
    org: string
    selected: boolean
    owner: boolean
    post: GovernancePost
  }) => ReactNode
}) {
  const [creating, setCreating] = useState(false)
  const [tab, setTab] = useState<Tab>(security ? 'methods' : 'mine')
  const [org, setOrg] = useState('')
  const [owner, setOwner] = useState(false)
  const [rows, setRows] = useState<Array<Row>>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [next, setNext] = useState(false)
  async function run(view: Tab, scope = '', change?: Record<string, string>, cursor = '') {
    setBusy(true)
    setNote('')
    try {
      if (change) {
        const result = await post(change)
        if (result.signedOut) {
          window.location.reload()
          return
        }
        setNote('已完成')
      }
      const page = (await post({ op: view, org: scope, cursor })) as Array<Row>
      setRows(cursor ? [...rows, ...page] : page)
      setNext(page.length === 25 && view !== 'sessions' && view !== 'methods')
      setTab(view)
      setOrg(scope)
    } catch {
      setNote('操作未完成。請確認權限、資料與登入時效。')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void run(security ? 'methods' : 'mine')
  }, [])
  const last = rows.at(-1)
  const selected = tab === 'members' || tab === 'sent'
  const modules = renderModules({ org, selected, owner, post })
  function act(op: string, r?: Row) {
    if (
      ['unlink', 'logoutAll', 'remove', 'owner', 'member', 'revoke'].includes(op) &&
      !window.confirm('確認執行這項操作？解除綁定會登出所有裝置。')
    )
      return
    const view = op === 'member' || op === 'remove' || op === 'owner' ? 'mine' : tab
    void run(view, view === 'mine' ? '' : org, {
      op,
      org: r?.org ?? org,
      id: r?.id ?? '',
      target: r?.target ?? r?.userId ?? '',
    })
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-5">
      <section className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4">
        {security && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">帳號識別資訊</summary>
            <p className="mt-1 font-mono break-all">{userId}</p>
          </details>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav
            aria-label={security ? '安全性分頁' : '組織管理分頁'}
            className="flex items-center gap-1 rounded-lg bg-muted/60 p-1"
          >
            {(security ? (['sessions', 'methods'] as const) : (['mine', 'inbox'] as const)).map(
              (t) => (
                <Button
                  type="button"
                  size="sm"
                  variant={tab === t ? 'default' : 'ghost'}
                  key={t}
                  onClick={() => run(t)}
                >
                  {tabs[t]}
                </Button>
              ),
            )}
          </nav>
          {tab === 'mine' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setCreating((value) => !value)}
            >
              {creating ? '取消建立' : '新增組織'}
            </Button>
          )}
          {selected && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              nativeButton={false}
              role="link"
              render={<Link to="/$owner" params={{ owner: org }} />}
            >
              進入 /{org} 工作區 →
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            {selected ? org + ' · ' : ''}
            {tabs[tab]}
          </h2>
          {selected && owner && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => run(tab === 'sent' ? 'members' : 'sent', org)}
            >
              {tab === 'sent' ? '已加入成員' : '查看已送出邀請'}
            </Button>
          )}
          {tab === 'sessions' && (
            <Button type="button" size="sm" variant="destructive" onClick={() => act('logoutAll')}>
              登出所有裝置
            </Button>
          )}
        </div>

        {tab === 'mine' && creating && (
          <form
            className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              void run('mine', '', {
                op: 'create',
                org: field(data, 'org'),
                name: field(data, 'name'),
              })
            }}
          >
            <Input name="org" required maxLength={39} placeholder="組織代號（英數與連字號）" />
            <Input name="name" required maxLength={100} placeholder="組織名稱" />
            <Button type="submit">建立組織</Button>
          </form>
        )}

        {selected && <Teams key={org} org={org} owner={owner} post={post} />}

        {selected && owner && (
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              void run('sent', org, {
                op: 'invite',
                org,
                target: field(new FormData(e.currentTarget), 'target'),
              })
            }}
          >
            <Input name="target" required placeholder="對方的帳號 ID" />
            <Button type="submit">邀請成員</Button>
          </form>
        )}

        {tab === 'methods' && (
          <p className="text-xs text-muted-foreground">
            解除綁定需在登入後五分鐘內完成，至少保留一種登入方式。
          </p>
        )}

        {rows.length > 0 ? (
          <div className="grid gap-2">
            {rows.map((r) => (
              <div
                key={r.id ?? r.org + r.userId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm"
              >
                {tab === 'mine' && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setOwner(r.role === 'owner')
                        void run('members', r.org)
                      }}
                    >
                      {r.org} · {r.role}
                    </Button>
                    <Link
                      to="/$owner"
                      params={{ owner: r.org }}
                      className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      前往空間 →
                    </Link>
                  </>
                )}
                {tab === 'members' && (
                  <>
                    <span className="min-w-0 break-all font-mono text-xs">
                      {r.userId} · {r.role}
                    </span>
                    {owner && (
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => act(r.role === 'owner' ? 'member' : 'owner', r)}
                        >
                          {r.role === 'owner' ? '降為成員' : '升為擁有者'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => act('remove', r)}
                        >
                          移除
                        </Button>
                      </div>
                    )}
                  </>
                )}
                {(tab === 'sent' || tab === 'inbox') && (
                  <>
                    <span className="min-w-0 break-all">
                      {tab === 'sent' ? r.target : r.org} ·{' '}
                      {r.status === 'pending' && r.expires <= Date.now() ? '已到期' : r.status}
                    </span>
                    {r.status === 'pending' &&
                      r.expires > Date.now() &&
                      (tab === 'sent' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => act('revoke', r)}
                        >
                          撤銷
                        </Button>
                      ) : (
                        <div className="flex gap-1.5">
                          <Button type="button" size="sm" onClick={() => act('accept', r)}>
                            接受
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => act('decline', r)}
                          >
                            拒絕
                          </Button>
                        </div>
                      ))}
                  </>
                )}
                {tab === 'sessions' && (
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
                )}
                {tab === 'methods' && (
                  <>
                    <span className="text-xs tabular-nums">
                      {r.provider} · {new Date(r.boundAt).toLocaleString()}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={rows.length === 1}
                      onClick={() => act('unlink', r)}
                    >
                      解除綁定
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          !busy && <p className="text-sm text-muted-foreground">目前沒有資料。</p>
        )}

        {next && last && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => run(tab, org, undefined, last.org + '_' + (last.target ?? last.userId))}
          >
            載入更多
          </Button>
        )}
        {(busy || note) && (
          <p role="status" className="text-xs text-muted-foreground">
            {busy ? '處理中…' : note}
          </p>
        )}
      </section>

      {modules && (
        <section className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4">
          {modules}
        </section>
      )}
    </fieldset>
  )
}
