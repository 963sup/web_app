import { Attendance } from './attendance'
import { Resources } from './resources'
import { Enterprises } from './enterprises'
import { Repositories } from './repositories'
import { Teams } from './teams'
import { useEffect, useState } from 'react'

async function post(operation: Record<string, string | number>) {
  const res = await fetch('/api/identity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'manage', operation }),
  })
  if (!res.ok) throw Error('Denied')
  return res.json()
}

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
export function Panel({ userId }: { userId: string }) {
  const [tab, setTab] = useState<Tab>('mine')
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
    void run('mine')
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
    <fieldset
      disabled={busy}
      className="grid min-w-0 gap-3 break-all border-b border-slate-600 pb-5 [&_button]:rounded [&_button]:bg-slate-700 [&_button]:px-3 [&_button]:py-2 [&_input]:w-full [&_input]:rounded [&_input]:border [&_input]:p-2"
    >
      <small>我的帳號 ID　{userId}</small>
      <Enterprises post={post} user={userId} />
      <Attendance
        key={'duty:' + org + owner}
        org={selected ? org : ''}
        admin={selected && owner}
        post={post}
      />
      <Resources
        key={'ops:' + org + owner}
        org={selected ? org : ''}
        admin={selected && owner}
        post={post}
      />
      <Repositories
        key={selected ? org : userId + ':'}
        org={selected ? org : ''}
        user={userId}
        owner={owner}
        post={post}
      />
      <nav className="flex flex-wrap gap-2">
        {(['mine', 'inbox', 'sessions', 'methods'] as const).map((t) => (
          <button key={t} onClick={() => run(t)}>
            {tabs[t]}
          </button>
        ))}
      </nav>
      <strong>
        {selected ? org + ' · ' : ''}
        {tabs[tab]}
      </strong>
      {tab === 'mine' && (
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
          <input name="org" required maxLength={39} placeholder="組織代號（英數與連字號）" />
          <input name="name" required maxLength={100} placeholder="組織名稱" />
          <button>建立組織</button>
        </form>
      )}
      {selected && <Teams key={org} org={org} owner={owner} post={post} />}
      {selected && owner && (
        <>
          <button onClick={() => run(tab === 'sent' ? 'members' : 'sent', org)}>
            {tab === 'sent' ? '已加入成員' : '查看已送出邀請'}
          </button>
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
            <input name="target" required placeholder="對方的帳號 ID" />
            <button>邀請成員</button>
          </form>
        </>
      )}
      {tab === 'sessions' && <button onClick={() => act('logoutAll')}>登出所有裝置</button>}
      {tab === 'methods' && <small>解除綁定需在登入後五分鐘內完成，至少保留一種登入方式。</small>}
      {rows.map((r) => (
        <div
          key={r.id ?? r.org + r.userId}
          className="flex flex-wrap gap-2 rounded bg-slate-800 p-3"
        >
          {tab === 'mine' && (
            <button
              onClick={() => {
                setOwner(r.role === 'owner')
                void run('members', r.org)
              }}
            >
              {r.org} · {r.role}
            </button>
          )}
          {tab === 'members' && (
            <>
              {r.userId} · {r.role}
              {owner && (
                <>
                  <button onClick={() => act(r.role === 'owner' ? 'member' : 'owner', r)}>
                    {r.role === 'owner' ? '降為成員' : '升為擁有者'}
                  </button>
                  <button onClick={() => act('remove', r)}>移除</button>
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
                  <button onClick={() => act('revoke', r)}>撤銷</button>
                ) : (
                  <>
                    <button onClick={() => act('accept', r)}>接受</button>
                    <button onClick={() => act('decline', r)}>拒絕</button>
                  </>
                ))}
            </>
          )}
          {tab === 'sessions' && (
            <>
              {r.current ? '目前裝置' : '其他工作階段'} · {new Date(r.issued).toLocaleString()}
              <button onClick={() => act('end', r)}>登出此裝置</button>
            </>
          )}
          {tab === 'methods' && (
            <>
              {r.provider} · {new Date(r.boundAt).toLocaleString()}
              <button disabled={rows.length === 1} onClick={() => act('unlink', r)}>
                解除綁定
              </button>
            </>
          )}
        </div>
      ))}
      {next && last && (
        <button
          onClick={() => run(tab, org, undefined, last.org + '_' + (last.target ?? last.userId))}
        >
          載入更多
        </button>
      )}
      <p role="status">{busy ? '處理中…' : note}</p>
    </fieldset>
  )
}
