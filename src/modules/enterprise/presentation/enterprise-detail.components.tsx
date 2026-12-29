import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

export type EnterpriseDetailView = {
  name: string
  admin: boolean
  links: Array<{ org: string; active: boolean; id: string | null }>
  teams: Array<string>
}

export type EnterpriseRosterMember = { org: string; user: string; label?: string }
export type EnterpriseTeamCandidate = { user: string; label: string }

function formValue(form: HTMLFormElement, key: string) {
  const v = new FormData(form).get(key)
  return typeof v === 'string' ? v.trim() : ''
}

export function EnterpriseDetail({
  data,
  onMutate,
  onLoadRoster,
  onLoadCandidates,
}: {
  data: EnterpriseDetailView
  onMutate: (payload: Record<string, string>) => Promise<void>
  onLoadRoster: (team: string) => Promise<Array<EnterpriseRosterMember>>
  onLoadCandidates: (team: string, org: string) => Promise<Array<EnterpriseTeamCandidate>>
}) {
  const [team, setTeam] = useState('')
  const [roster, setRoster] = useState<Array<EnterpriseRosterMember>>([])
  const [memberOrg, setMemberOrg] = useState('')
  const [candidates, setCandidates] = useState<Array<EnterpriseTeamCandidate>>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const activeOrgs = data.links.filter((l) => l.active)

  async function selectTeam(nextTeam: string) {
    setBusy(true)
    setError('')
    setMemberOrg('')
    setCandidates([])
    try {
      setRoster(await onLoadRoster(nextTeam))
      setTeam(nextTeam)
    } catch {
      setError('無法載入企業團隊成員。')
    } finally {
      setBusy(false)
    }
  }

  async function selectMemberOrg(org: string) {
    setMemberOrg(org)
    setCandidates([])
    if (!org || !team) return
    setBusy(true)
    try {
      setCandidates(await onLoadCandidates(team, org))
    } catch {
      setError('無法載入可加入的成員。')
    } finally {
      setBusy(false)
    }
  }

  async function act(payload: Record<string, string>, reloadTeam?: string) {
    if (
      payload.action === 'detach' &&
      !window.confirm('確定取消申請或解除歸屬？既有企業授權將失效。')
    )
      return
    setBusy(true)
    setError('')
    try {
      await onMutate(payload)
      if (reloadTeam) {
        setRoster(await onLoadRoster(reloadTeam))
        setMemberOrg('')
        setCandidates([])
      } else if (payload.action === 'removeTeam') {
        setTeam('')
        setRoster([])
      }
    } catch {
      setError('無法完成操作，請確認代號、申請狀態與管理權限。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset disabled={busy} className="grid gap-5">
      <header className="grid gap-1 border-b border-border pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">{data.name}</h1>
        <p className="text-xs text-muted-foreground">
          {data.admin ? '企業擁有者' : '企業成員'} · {data.links.length} 個關聯組織 ·{' '}
          {data.teams.length} 個企業團隊
        </p>
      </header>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="text-base font-semibold">所屬組織</h2>
        <div className="grid gap-2">
          {data.links.map((l) => (
            <div
              key={l.org}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-sm"
            >
              <Link
                to="/$owner"
                params={{ owner: l.org }}
                className="font-medium text-foreground hover:underline"
              >
                /{l.org}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {l.active ? '已加入' : '待核准'}
                </span>
              </Link>
              <div className="flex items-center gap-2">
                {data.admin && !l.active && l.id && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void act({ action: 'approve', org: l.org, id: l.id ?? '' })}
                  >
                    核准歸屬
                  </Button>
                )}
                {(data.admin || !l.active) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void act({ action: 'detach', org: l.org, id: l.id ?? '' })}
                  >
                    {l.active ? '解除歸屬' : '取消申請'}
                  </Button>
                )}
                <Link
                  to="/$owner"
                  params={{ owner: l.org }}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  前往空間 →
                </Link>
              </div>
            </div>
          ))}
          {!data.links.length && <p className="text-sm text-muted-foreground">尚無關聯組織。</p>}
        </div>
      </section>

      <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="text-base font-semibold">企業團隊</h2>
        {data.admin && (
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              const name = formValue(form, 'team').toLowerCase()
              if (!name) return
              void act({ action: 'team', team: name })
              form.reset()
            }}
          >
            <Input name="team" required placeholder="新企業團隊代號" />
            <Button type="submit" size="sm">
              建立企業團隊
            </Button>
          </form>
        )}

        <div className="flex flex-wrap gap-2">
          {data.teams.map((t) => (
            <Button
              key={t}
              type="button"
              size="sm"
              variant={t === team ? 'default' : 'outline'}
              onClick={() => void selectTeam(t)}
            >
              {t}
            </Button>
          ))}
          {!data.teams.length && <p className="text-sm text-muted-foreground">尚無企業團隊。</p>}
        </div>

        {team && (
          <div className="grid gap-3 rounded-lg border border-border bg-background/60 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <strong className="font-medium">{team} · 團隊成員</strong>
              {data.admin && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => void act({ action: 'removeTeam', team })}
                >
                  刪除團隊
                </Button>
              )}
            </div>

            {data.admin && (
              <form
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void act(
                    {
                      action: 'add',
                      team,
                      org: formValue(form, 'org'),
                      target: formValue(form, 'target'),
                    },
                    team,
                  )
                }}
              >
                <NativeSelect
                  name="org"
                  aria-label="成員所屬組織"
                  required
                  value={memberOrg}
                  onChange={(event) => void selectMemberOrg(event.target.value)}
                >
                  <NativeSelectOption value="">選擇組織</NativeSelectOption>
                  {activeOrgs.map((l) => (
                    <NativeSelectOption key={l.org} value={l.org}>
                      {l.org}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <NativeSelect
                  name="target"
                  aria-label="選擇企業成員"
                  required
                  defaultValue=""
                  disabled={!memberOrg || !candidates.length}
                >
                  <NativeSelectOption value="">選擇成員</NativeSelectOption>
                  {candidates.map((c) => (
                    <NativeSelectOption key={c.user} value={c.user}>
                      {c.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <Button type="submit" size="sm" disabled={!memberOrg || !candidates.length}>
                  加入企業團隊
                </Button>
              </form>
            )}

            <div className="grid gap-1.5">
              {roster.map((m) => (
                <div
                  key={m.org + ':' + m.user}
                  className="flex items-center justify-between gap-2 rounded border border-border px-3 py-1.5"
                >
                  <span className="text-sm">
                    {m.org} · {m.label ?? m.user}
                  </span>
                  {data.admin && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void act({ action: 'drop', team, org: m.org, target: m.user }, team)
                      }
                    >
                      移出
                    </Button>
                  )}
                </div>
              ))}
              {!roster.length && <p className="text-xs text-muted-foreground">尚無成員。</p>}
            </div>
          </div>
        )}
      </section>
    </fieldset>
  )
}
