import { useState } from 'react'

type Node = {
  team: string
  parent: string
  role: 'member' | 'maintainer' | 'inherited' | null
  owner: boolean
}
type Person = { userId: string; role: 'maintainer' | 'member' }
type Props = {
  org: string
  owner: boolean
  post: (data: Record<string, string>) => Promise<unknown>
}
const labels = { member: '直接成員', maintainer: '維護者', inherited: '繼承成員' }
export function Teams({ org, owner, post }: Props) {
  const [nodes, setNodes] = useState<Array<Node> | null>(null)
  const [roster, setRoster] = useState({ selected: '', people: [] as Array<Person>, more: false })
  const { selected, people, more } = roster
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = nodes?.find((n) => n.team === selected)
  const admin = current?.owner ?? owner
  const editor = admin || current?.role === 'maintainer'
  async function run(action: string, team = '', target = '', parent = '', cursor = '') {
    if (action === 'delete' && !window.confirm('確定刪除空團隊 ' + team + '？')) return
    setBusy(true)
    setError('')
    try {
      const base = { op: 'team', org }
      if (action !== 'list' && action !== 'roster')
        await post({ ...base, action, team, target, parent })
      const next = action === 'delete' ? '' : team
      const tree = cursor ? nodes : ((await post({ ...base, action: 'list' })) as Array<Node>)
      const page = next
        ? ((await post({ ...base, action: 'roster', team: next, cursor })) as Array<Person>)
        : []
      setNodes(tree)
      setRoster({
        selected: next,
        people: cursor ? [...people, ...page] : page,
        more: page.length === 25,
      })
    } catch {
      setError('未完成。請重新整理團隊，確認權限、組織資格與父子關係。僅可刪除空的末層團隊。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-2 border-y border-slate-600 py-3">
      <button onClick={() => run('list')}>{nodes ? '重新整理團隊' : '組織團隊'}</button>
      {nodes && (
        <>
          {admin && (
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const slug = new FormData(e.currentTarget).get('slug')
                if (typeof slug === 'string')
                  void run('create', slug.trim().toLowerCase(), '', selected)
              }}
            >
              <input name="slug" placeholder="團隊代號" required maxLength={39} />
              <button>{selected ? '在 ' + selected + ' 建立子團隊' : '建立頂層團隊'}</button>
            </form>
          )}
          {nodes.map((n) => (
            <button
              key={n.team}
              aria-pressed={n.team === selected}
              className="text-left aria-pressed:ring-2"
              onClick={() => run('roster', n.team)}
            >
              {n.parent && n.parent + ' → '}
              {n.team}
              {n.role && ' · ' + labels[n.role]}
            </button>
          ))}
          {current && (
            <>
              <strong>{selected} · 直接成員</strong>
              {admin && (
                <>
                  <label>
                    父團隊
                    <select
                      className="w-full bg-slate-800 p-2"
                      value={current.parent}
                      onChange={(e) => run('move', selected, '', e.target.value)}
                    >
                      <option value="">無（頂層）</option>
                      {nodes
                        .filter((n) => n.team !== selected)
                        .map((n) => (
                          <option key={n.team} value={n.team}>
                            {n.team}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button onClick={() => run('delete', selected)}>刪除空團隊</button>
                </>
              )}
              {editor && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const id = new FormData(e.currentTarget).get('account')
                    if (typeof id === 'string') void run('add', selected, id.trim())
                  }}
                >
                  <input required name="account" placeholder="組織成員帳號 ID" />
                  <button>加入團隊</button>
                </form>
              )}
              {people.map((p) => (
                <div key={p.userId} className="grid gap-1">
                  {p.userId} · {labels[p.role]}
                  {admin && (
                    <button
                      onClick={() =>
                        run(p.role === 'member' ? 'promote' : 'demote', selected, p.userId)
                      }
                    >
                      {p.role === 'member' ? '任命維護者' : '解除維護者'}
                    </button>
                  )}
                  {(admin || (editor && p.role === 'member')) && (
                    <button onClick={() => run('drop', selected, p.userId)}>移出團隊</button>
                  )}
                </div>
              ))}
              {more && (
                <button onClick={() => run('roster', selected, '', '', people.at(-1)?.userId)}>
                  更多成員
                </button>
              )}
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}
