import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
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
  const [affiliationCandidates, setAffiliationCandidates] = useState<Array<string>>([])
  const [memberOrg, setMemberOrg] = useState('')
  const [memberCandidates, setMemberCandidates] = useState<Array<{ user: string; label: string }>>(
    [],
  )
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
    setMemberOrg('')
    setMemberCandidates([])
    try {
      const base = { op: 'enterprise', enterprise }
      if (action !== 'mine' && action !== 'details' && action !== 'roster')
        await post({ ...base, action, ...args })
      const groups = (await post({ op: 'enterprise', action: 'mine' })) as Array<string>
      setList(groups)
      setAffiliationCandidates(
        (await post({ op: 'enterprise', action: 'affiliationCandidates' })) as Array<string>,
      )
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
  async function selectMemberOrg(org: string) {
    setMemberOrg(org)
    setMemberCandidates([])
    if (!org) return
    setBusy(true)
    try {
      setMemberCandidates(
        (await post({
          op: 'enterprise',
          action: 'teamCandidates',
          enterprise: key,
          team,
          org,
        })) as Array<{ user: string; label: string }>,
      )
    } catch {
      setError('無法載入可加入的成員。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-2 border-b border-input pb-3">
      <Button type="button" onClick={() => run('mine')}>
        我的企業
      </Button>
      {list && (
        <>
          {list.map((g) => (
            <Button type="button" key={g} onClick={() => run('details', g)}>
              {g}
            </Button>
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
              <Input name="slug" required placeholder="新企業代號" />
              <Input name="name" required placeholder="企業名稱" />
              <Button type="submit">建立企業</Button>
            </form>
            <form
              className="mt-3 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                void run('request', value(form, 'group').toLowerCase(), { org: value(form, 'org') })
              }}
            >
              <Input name="group" required placeholder="要加入的企業代號" />
              <NativeSelect
                name="org"
                aria-label="我管理的組織"
                required
                defaultValue=""
                className="w-full"
              >
                <NativeSelectOption value="">選擇組織</NativeSelectOption>
                {affiliationCandidates.map((org) => (
                  <NativeSelectOption key={org} value={org}>
                    {org}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Button type="submit" disabled={!affiliationCandidates.length}>
                申請歸屬
              </Button>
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
                <Button type="button" onClick={() => setScope(l.org)}>
                  {l.org}
                </Button>
              ) : (
                <span>{l.org} · 待核准</span>
              )}
              {!l.active && detail.admin && l.id && (
                <Button
                  type="button"
                  onClick={() => run('approve', key, { org: l.org, id: l.id! })}
                >
                  核准
                </Button>
              )}
              {l.id && (
                <Button type="button" onClick={() => run('detach', key, { org: l.org, id: l.id! })}>
                  {l.active ? '解除歸屬' : '取消申請'}
                </Button>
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
              <Input name="team" placeholder="企業團隊代號" required />
              <Button type="submit">建立企業團隊</Button>
            </form>
          )}
          {detail.teams.map((t) =>
            detail.admin ? (
              <Button type="button" key={t} onClick={() => run('roster', key, { team: t })}>
                {t}
              </Button>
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
                <NativeSelect
                  aria-label="成員所屬組織"
                  className="bg-muted p-2"
                  name="org"
                  value={memberOrg}
                  onChange={(event) => void selectMemberOrg(event.target.value)}
                  required
                >
                  <NativeSelectOption value="">選擇組織</NativeSelectOption>
                  {detail.links
                    .filter((l) => l.active)
                    .map((l) => (
                      <NativeSelectOption key={l.org}>{l.org}</NativeSelectOption>
                    ))}
                </NativeSelect>
                <NativeSelect
                  name="target"
                  aria-label="選擇企業團隊成員"
                  required
                  defaultValue=""
                  className="w-full"
                  disabled={!memberCandidates.length}
                >
                  <NativeSelectOption value="">選擇成員</NativeSelectOption>
                  {memberCandidates.map((member) => (
                    <NativeSelectOption key={member.user} value={member.user}>
                      {member.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <Button type="submit" disabled={!memberCandidates.length}>
                  加入 {team}
                </Button>
              </form>
              {people.map((p) => (
                <div key={p.user}>
                  {p.org} · {p.user}
                  <Button type="button" onClick={() => run('drop', key, { team, target: p.user })}>
                    移出企業團隊
                  </Button>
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
