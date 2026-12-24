import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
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
    <fieldset disabled={busy} className="grid min-w-0 gap-4 border-b border-input pb-5">
      {security && (
        <details className="text-xs text-muted-foreground">
          <summary>帳號識別資訊</summary>
          <p className="break-all">{userId}</p>
        </details>
      )}
      {renderModules({ org, selected, owner, post })}
      <nav className="flex flex-wrap gap-2">
        {(security ? (['sessions', 'methods'] as const) : (['mine', 'inbox'] as const)).map((t) => (
          <Button
            type="button"
            variant={tab === t ? 'default' : 'outline'}
            key={t}
            onClick={() => run(t)}
          >
            {tabs[t]}
          </Button>
        ))}
      </nav>
      <strong>
        {selected ? org + ' · ' : ''}
        {tabs[tab]}
      </strong>
      {tab === 'mine' && (
        <Button type="button" variant="outline" onClick={() => setCreating((value) => !value)}>
          {creating ? '取消建立' : '新增組織'}
        </Button>
      )}
      {tab === 'mine' && creating && (
        <form
          className="grid gap-2"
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
        <>
          <Button type="button" onClick={() => run(tab === 'sent' ? 'members' : 'sent', org)}>
            {tab === 'sent' ? '已加入成員' : '查看已送出邀請'}
          </Button>
          <form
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
        </>
      )}
      {tab === 'sessions' && (
        <Button type="button" onClick={() => act('logoutAll')}>
          登出所有裝置
        </Button>
      )}
      {tab === 'methods' && <small>解除綁定需在登入後五分鐘內完成，至少保留一種登入方式。</small>}
      {rows.map((r) => (
        <div key={r.id ?? r.org + r.userId} className="flex flex-wrap gap-2 rounded bg-muted p-3">
          {tab === 'mine' && (
            <Button
              type="button"
              onClick={() => {
                setOwner(r.role === 'owner')
                void run('members', r.org)
              }}
            >
              {r.org} · {r.role}
            </Button>
          )}
          {tab === 'members' && (
            <>
              {r.userId} · {r.role}
              {owner && (
                <>
                  <Button
                    type="button"
                    onClick={() => act(r.role === 'owner' ? 'member' : 'owner', r)}
                  >
                    {r.role === 'owner' ? '降為成員' : '升為擁有者'}
                  </Button>
                  <Button type="button" onClick={() => act('remove', r)}>
                    移除
                  </Button>
                </>
              )}
            </>
          )}
          {(tab === 'sent' || tab === 'inbox') && (
            <>
              {tab === 'sent' ? r.target : r.org} ·{' '}
              {r.status === 'pending' && r.expires <= Date.now() ? '已到期' : r.status}
              {r.status === 'pending' &&
                r.expires > Date.now() &&
                (tab === 'sent' ? (
                  <Button type="button" onClick={() => act('revoke', r)}>
                    撤銷
                  </Button>
                ) : (
                  <>
                    <Button type="button" onClick={() => act('accept', r)}>
                      接受
                    </Button>
                    <Button type="button" onClick={() => act('decline', r)}>
                      拒絕
                    </Button>
                  </>
                ))}
            </>
          )}
          {tab === 'sessions' && (
            <>
              {r.current ? '目前裝置' : '其他工作階段'} · {new Date(r.issued).toLocaleString()}
              <Button type="button" onClick={() => act('end', r)}>
                登出此裝置
              </Button>
            </>
          )}
          {tab === 'methods' && (
            <>
              {r.provider} · {new Date(r.boundAt).toLocaleString()}
              <Button type="button" disabled={rows.length === 1} onClick={() => act('unlink', r)}>
                解除綁定
              </Button>
            </>
          )}
        </div>
      ))}
      {next && last && (
        <Button
          type="button"
          onClick={() => run(tab, org, undefined, last.org + '_' + (last.target ?? last.userId))}
        >
          載入更多
        </Button>
      )}
      <p role="status">{busy ? '處理中…' : note}</p>
    </fieldset>
  )
}
