import { useState } from 'react'
import type { ReactNode } from 'react'

type Props = {
  post: (data: Record<string, string>) => Promise<unknown>
  renderRepositories: (org: string) => ReactNode
}
type Detail = {
  admin: boolean
  name: string
  teams: Array<string>
  links: Array<{ org: string; id: string | null; active: boolean }>
}
function value(form: HTMLFormElement, key: string) {
  const v = new FormData(form).get(key)
  return typeof v === 'string' ? v.trim() : ''
}
export function Enterprises({ post, renderRepositories }: Props) {
  const [list, setList] = useState<Array<string> | null>(null)
  const [selection, setSelection] = useState<{
    key: string
    detail: Detail
    team: string
    people: Array<{ org: string; user: string }>
  } | null>(null)
  const key = selection?.key ?? ''
  const detail = selection?.detail ?? null
  const team = selection?.team ?? ''
  const people = selection?.people ?? []
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [scope, setScope] = useState('')
  async function run(action: string, enterprise = key, args: Record<string, string> = {}) {
    if (action === 'detach' && !window.confirm('確定取消申請或解除歸屬？既有企業授權將失效。'))
      return
    setBusy(true)
    setError('')
    setScope('')
    try {
      const base = { op: 'enterprise', enterprise }
      if (action !== 'mine' && action !== 'details' && action !== 'roster')
        await post({ ...base, action, ...args })
      const groups = (await post({ op: 'enterprise', action: 'mine' })) as Array<string>
      setList(groups)
      const active =
        action === 'mine' || (action === 'detach' && !groups.includes(enterprise)) ? '' : enterprise
      const selected = 'team' in args ? args.team : ''
      const data = active ? ((await post({ ...base, action: 'details' })) as Detail) : null
      const roster = selected
        ? ((await post({ ...base, action: 'roster', team: selected })) as Array<{
            org: string
            user: string
          }>)
        : []
      setSelection(data ? { key: active, detail: data, team: selected, people: roster } : null)
    } catch {
      setSelection(null)
      setError('無法完成操作，請確認代號、申請狀態和管理資格。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-2 border-b border-slate-600 pb-3">
      <button onClick={() => run('mine')}>我的企業</button>
      {list && (
        <>
          {list.map((g) => (
            <button key={g} onClick={() => run('details', g)}>
              {g}
            </button>
          ))}
          <details>
            <summary>建立企業或申請組織歸屬</summary>
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                void run('create', value(form, 'slug').toLowerCase(), { name: value(form, 'name') })
              }}
            >
              <input name="slug" required placeholder="新企業代號" />
              <input name="name" required placeholder="企業名稱" />
              <button>建立企業</button>
            </form>
            <form
              className="mt-3 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                void run('request', value(form, 'group').toLowerCase(), { org: value(form, 'org') })
              }}
            >
              <input name="group" required placeholder="要加入的企業代號" />
              <input name="org" required placeholder="我管理的組織代號" />
              <button>申請歸屬</button>
            </form>
          </details>
        </>
      )}
      {detail && (
        <>
          <strong>
            {detail.name} · {detail.admin ? '企業擁有者' : '組織歸屬'}
          </strong>
          {detail.links.map((l) => (
            <div key={l.org} className="flex flex-wrap gap-2">
              {l.active ? (
                <button onClick={() => setScope(l.org)}>{l.org}</button>
              ) : (
                <span>{l.org} · 待核准</span>
              )}
              {!l.active && detail.admin && l.id && (
                <button onClick={() => run('approve', key, { org: l.org, id: l.id! })}>核准</button>
              )}
              {l.id && (
                <button onClick={() => run('detach', key, { org: l.org, id: l.id! })}>
                  {l.active ? '解除歸屬' : '取消申請'}
                </button>
              )}
            </div>
          ))}
          {scope && renderRepositories(scope)}
          <strong>企業團隊</strong>
          {detail.admin && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void run('createTeam', key, { team: value(e.currentTarget, 'team').toLowerCase() })
              }}
            >
              <input name="team" placeholder="企業團隊代號" required />
              <button>建立企業團隊</button>
            </form>
          )}
          {detail.teams.map((t) =>
            detail.admin ? (
              <button key={t} onClick={() => run('roster', key, { team: t })}>
                {t}
              </button>
            ) : (
              <span key={t}>{t}</span>
            ),
          )}
          {team && detail.admin && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void run('add', key, {
                    team,
                    org: value(form, 'org'),
                    target: value(form, 'target'),
                  })
                }}
              >
                <select aria-label="成員所屬組織" className="bg-slate-800 p-2" name="org" required>
                  {detail.links
                    .filter((l) => l.active)
                    .map((l) => (
                      <option key={l.org}>{l.org}</option>
                    ))}
                </select>
                <input name="target" placeholder="成員帳號 ID" required />
                <button>加入 {team}</button>
              </form>
              {people.map((p) => (
                <div key={p.user}>
                  {p.org} · {p.user}
                  <button onClick={() => run('drop', key, { team, target: p.user })}>
                    移出企業團隊
                  </button>
                </div>
              ))}
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}
