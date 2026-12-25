import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Separator } from '@/interfaces/shadcn/separator'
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
    <fieldset disabled={busy} className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">企業管理</h2>
        <Button
          type="button"
          size="sm"
          variant={list ? 'secondary' : 'outline'}
          onClick={() => run('mine')}
        >
          我的企業
        </Button>
      </div>
      {list && (
        <div className="grid gap-3">
          {list.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {list.map((g) => (
                <Button
                  type="button"
                  size="sm"
                  variant={g === key ? 'default' : 'outline'}
                  key={g}
                  onClick={() => run('details', g)}
                >
                  {g}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">尚未加入任何企業。</p>
          )}
          <details className="rounded-lg border border-border bg-background/60 p-3 text-sm">
            <summary className="cursor-pointer font-medium">建立企業或申請組織歸屬</summary>
            <div className="mt-3 grid gap-4">
              <form
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void run('create', value(form, 'slug').toLowerCase(), {
                    name: value(form, 'name'),
                  })
                }}
              >
                <Input name="slug" required placeholder="新企業代號" />
                <Input name="name" required placeholder="企業名稱" />
                <Button type="submit" size="sm">
                  建立企業
                </Button>
              </form>
              <Separator />
              <form
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void run('request', value(form, 'group').toLowerCase(), {
                    org: value(form, 'org'),
                  })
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
                <Button type="submit" size="sm" disabled={!affiliationCandidates.length}>
                  申請歸屬
                </Button>
              </form>
            </div>
          </details>
        </div>
      )}
      {detail && (
        <div className="grid gap-3 rounded-lg border border-border bg-background/60 p-3 text-sm">
          <strong>
            {detail.name} · {detail.admin ? '企業擁有者' : '組織歸屬'}
          </strong>
          <div className="grid gap-2">
            {detail.links.map((l) => (
              <div
                key={l.org}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 px-3 py-2"
              >
                {l.active ? (
                  <Button
                    type="button"
                    size="sm"
                    variant={scope === l.org ? 'default' : 'outline'}
                    onClick={() => setScope(l.org)}
                  >
                    {l.org}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">{l.org} · 待核准</span>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {!l.active && detail.admin && l.id && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => run('approve', key, { org: l.org, id: l.id! })}
                    >
                      核准
                    </Button>
                  )}
                  {l.id && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => run('detach', key, { org: l.org, id: l.id! })}
                    >
                      {l.active ? '解除歸屬' : '取消申請'}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {scope && (
            <div className="grid gap-3 pt-1">
              <Separator />
              {renderRepositories(scope)}
            </div>
          )}
          <Separator />
          <strong className="text-sm">企業團隊</strong>
          {detail.admin && (
            <form
              className="grid gap-2 sm:grid-cols-[1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault()
                void run('createTeam', key, { team: value(e.currentTarget, 'team').toLowerCase() })
              }}
            >
              <Input name="team" placeholder="企業團隊代號" required />
              <Button type="submit" size="sm">
                建立企業團隊
              </Button>
            </form>
          )}
          <div className="flex flex-wrap gap-2">
            {detail.teams.map((t) =>
              detail.admin ? (
                <Button
                  type="button"
                  size="sm"
                  variant={t === team ? 'default' : 'outline'}
                  key={t}
                  onClick={() => run('roster', key, { team: t })}
                >
                  {t}
                </Button>
              ) : (
                <span key={t} className="text-xs text-muted-foreground">
                  {t}
                </span>
              ),
            )}
          </div>
          {team && detail.admin && (
            <div className="grid gap-2">
              <form
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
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
                  name="org"
                  value={memberOrg}
                  onChange={(event) => void selectMemberOrg(event.target.value)}
                  required
                  className="w-full"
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
                <Button type="submit" size="sm" disabled={!memberCandidates.length}>
                  加入 {team}
                </Button>
              </form>
              {people.map((p) => (
                <div
                  key={p.user}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 px-3 py-2 text-xs"
                >
                  <span className="font-mono break-all">
                    {p.org} · {p.user}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => run('drop', key, { team, target: p.user })}
                  >
                    移出企業團隊
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
