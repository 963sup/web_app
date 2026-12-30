import { formatRelativeAge } from '@/interfaces/shadcn/format'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

type EnterpriseInternalRepo = {
  owner: string
  name: string
  description: string
}

type EnterpriseOwnerView = {
  user: string
  label: string
}

export type EnterpriseAuditEntry = {
  id: string
  actorLabel: string
  action: string
  outcome: 'allowed' | 'denied'
  targetKind: string
  targetId: string
  occurredAtMs: number
  summary: Readonly<Record<string, string | number | boolean | null>>
}

type EnterprisePolicyView = {
  allowInternalRepositories: boolean
  allowOutsideCollaborators: boolean
  maxBasePermission: 'none' | 'read' | 'write'
}

export type EnterpriseDetailView = {
  name: string
  admin: boolean
  links: Array<{ org: string; active: boolean; id: string | null }>
  teams: Array<string>
  owners?: Array<EnterpriseOwnerView>
  internalRepos?: Array<EnterpriseInternalRepo>
  policy?: EnterprisePolicyView
}

export type EnterpriseRosterMember = { org: string; user: string; label?: string }
export type EnterpriseTeamCandidate = { user: string; label: string }

export type EnterpriseSection = 'repos' | 'orgs' | 'teams' | 'owners' | 'policies' | 'audit'

const sectionTitles: Record<EnterpriseSection, string> = {
  repos: '內部儲存庫',
  orgs: '所屬組織',
  teams: '企業團隊',
  owners: '企業擁有者',
  policies: '治理政策',
  audit: '稽核紀錄',
}

const auditActionLabels: Record<string, string> = {
  'enterprise.create': '建立企業',
  'enterprise.org-requested': '申請組織歸屬',
  'enterprise.org-approved': '核准組織歸屬',
  'enterprise.org-detached': '解除組織歸屬',
  'enterprise.team-created': '建立企業團隊',
  'enterprise.team-member-added': '加入企業團隊成員',
  'enterprise.team-member-removed': '移出企業團隊成員',
  'enterprise.owner-added': '新增企業擁有者',
  'enterprise.owner-removed': '移除企業擁有者',
  'enterprise.policy-updated': '更新企業治理政策',
}

function formValue(form: HTMLFormElement, key: string) {
  const v = new FormData(form).get(key)
  return typeof v === 'string' ? v.trim() : ''
}

/** GitHub-style enterprise directory: primary tap enters `/enterprises/$enterprise` directly. */
export function EnterpriseDirectory({
  creating,
  setCreating,
  enterprises,
  loading = false,
  onMutate,
  onLoadOrgCandidates,
}: {
  creating: boolean
  setCreating: (open: boolean) => void
  enterprises: ReadonlyArray<string>
  loading?: boolean
  onMutate: (payload: Record<string, string>) => Promise<void>
  onLoadOrgCandidates: () => Promise<Array<string>>
}) {
  const [requesting, setRequesting] = useState(false)
  const mode = creating ? 'create' : requesting ? 'request' : null
  function setMode(next: 'create' | 'request' | null) {
    setRequesting(next === 'request')
    if (creating !== (next === 'create')) setCreating(next === 'create')
  }
  const [orgCandidates, setOrgCandidates] = useState<Array<string>>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function toggleRequest() {
    if (mode === 'request') {
      setMode(null)
      return
    }
    setMode('request')
    setNote('')
    setBusy(true)
    try {
      setOrgCandidates(await onLoadOrgCandidates())
    } catch {
      setOrgCandidates([])
    } finally {
      setBusy(false)
    }
  }

  async function submit(payload: Record<string, string>, successMessage: string) {
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload)
      setMode(null)
      setNote(successMessage)
    } catch {
      setNote('無法完成操作，請確認代號格式、所屬權限與歸屬狀態。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">企業</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === 'request' ? 'default' : 'outline'}
            onClick={() => void toggleRequest()}
          >
            申請組織歸屬
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === 'create' ? 'secondary' : 'outline'}
            onClick={() => setMode(creating ? null : 'create')}
          >
            {mode === 'create' ? '取消' : '新增企業'}
          </Button>
        </div>
      </div>

      {note && (
        <p role="status" className="text-xs text-muted-foreground">
          {note}
        </p>
      )}

      {mode === 'create' && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const enterprise = formValue(form, 'slug').toLowerCase()
            const name = formValue(form, 'name')
            if (!enterprise || !name) return
            void submit({ action: 'create', enterprise, name }, '已建立企業').then(() =>
              form.reset(),
            )
          }}
        >
          <Input name="slug" required maxLength={39} placeholder="企業代號（英數與連字號）" />
          <Input name="name" required maxLength={100} placeholder="企業名稱" />
          <Button type="submit" disabled={busy}>
            建立企業
          </Button>
        </form>
      )}

      {mode === 'request' && (
        <form
          className="grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const enterprise = formValue(form, 'enterprise').toLowerCase()
            const org = formValue(form, 'org')
            if (!enterprise || !org) return
            void submit({ action: 'request', enterprise, org }, '已送出組織歸屬申請').then(() =>
              form.reset(),
            )
          }}
        >
          <Input name="enterprise" required placeholder="目標企業代號" />
          {orgCandidates.length > 0 ? (
            <NativeSelect name="org" aria-label="選擇組織" required defaultValue="">
              <NativeSelectOption value="">選擇要歸屬的組織</NativeSelectOption>
              {orgCandidates.map((org) => (
                <NativeSelectOption key={org} value={org}>
                  /{org}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <Input name="org" required placeholder="尚無可歸屬組織（需為未歸屬組織的擁有者）" />
          )}
          <Button type="submit" disabled={busy || orgCandidates.length === 0}>
            送出申請
          </Button>
        </form>
      )}

      {enterprises.length > 0 ? (
        <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          <ItemGroup className="gap-0">
            {enterprises.map((slug, idx) => (
              <div key={slug}>
                {idx > 0 && <Separator inset />}
                <Item
                  render={<Link to="/enterprises/$enterprise" params={{ enterprise: slug }} />}
                  className="min-h-14 rounded-none px-4"
                >
                  <IconTile name="globe" tone="blue" />
                  <ItemContent>
                    <ItemTitle>{slug}</ItemTitle>
                    <ItemDescription>/enterprises/{slug}</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground/70" />
                </Item>
              </div>
            ))}
          </ItemGroup>
        </div>
      ) : (
        !loading && (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            尚未加入任何企業。可點擊上方「新增企業」建立，或「申請組織歸屬」加入既有企業。
          </p>
        )
      )}
    </div>
  )
}

/** GitHub-style enterprise overview & drill-down panels for `/enterprises/$enterprise`. */
export function EnterpriseDetail({
  slug,
  section = null,
  data,
  onMutate,
  onLoadRoster,
  onLoadCandidates,
  onLoadAudit,
}: {
  slug: string
  section?: EnterpriseSection | null
  data: EnterpriseDetailView
  onMutate: (payload: Record<string, string | boolean>) => Promise<void>
  onLoadRoster: (team: string) => Promise<Array<EnterpriseRosterMember>>
  onLoadCandidates: (team: string, org: string) => Promise<Array<EnterpriseTeamCandidate>>
  onLoadAudit: () => Promise<Array<EnterpriseAuditEntry>>
}) {
  const [team, setTeam] = useState('')
  const [roster, setRoster] = useState<Array<EnterpriseRosterMember>>([])
  const [memberOrg, setMemberOrg] = useState('')
  const [candidates, setCandidates] = useState<Array<EnterpriseTeamCandidate>>([])
  const [auditEntries, setAuditEntries] = useState<Array<EnterpriseAuditEntry> | null>(null)
  const [auditLoading, setAuditLoading] = useState(false)
  const [pendingDetach, setPendingDetach] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const internalRepos = Array.isArray(data.internalRepos) ? data.internalRepos : []
  const owners = Array.isArray(data.owners) ? data.owners : []
  const activeOrgs = data.links.filter((l) => l.active)
  const pendingCount = data.links.length - activeOrgs.length

  async function refreshAudit() {
    if (!data.admin) return
    setAuditLoading(true)
    setError('')
    try {
      setAuditEntries(await onLoadAudit())
    } catch {
      setError('無法載入稽核紀錄。')
    } finally {
      setAuditLoading(false)
    }
  }

  useEffect(() => {
    if (section !== 'audit' || !data.admin) return
    let active = true
    setAuditLoading(true)
    setError('')
    void onLoadAudit()
      .then((entries) => {
        if (active) setAuditEntries(entries)
      })
      .catch(() => {
        if (active) setError('無法載入稽核紀錄。')
      })
      .finally(() => {
        if (active) setAuditLoading(false)
      })
    return () => {
      active = false
    }
  }, [section, data.admin, slug])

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

  async function act(payload: Record<string, string | boolean>, reloadTeam?: string) {
    setBusy(true)
    setError('')
    setPendingDetach(null)
    try {
      await onMutate(payload)
      if (reloadTeam) {
        setRoster(await onLoadRoster(reloadTeam))
        setMemberOrg('')
        setCandidates([])
      }
    } catch {
      setError('無法完成操作，請確認代號、申請狀態與管理權限。')
    } finally {
      setBusy(false)
    }
  }

  const menuRows: ReadonlyArray<{
    key: EnterpriseSection
    label: string
    hint?: string
    icon: IconName
    tone: IconTone
    count?: number
  }> = [
    {
      key: 'repos',
      label: '內部儲存庫',
      icon: 'book',
      tone: 'zinc',
      count: internalRepos.length,
    },
    {
      key: 'orgs',
      label: '所屬組織',
      hint: pendingCount > 0 ? `${pendingCount} 待核准` : undefined,
      icon: 'building',
      tone: 'amber',
      count: data.links.length,
    },
    {
      key: 'teams',
      label: '企業團隊',
      icon: 'users',
      tone: 'blue',
      count: data.teams.length,
    },
    ...(data.admin
      ? [
          {
            key: 'owners' as const,
            label: '企業擁有者',
            icon: 'lock' as const,
            tone: 'violet' as const,
            count: owners.length,
          },
          {
            key: 'policies' as const,
            label: '治理政策',
            icon: 'settings' as const,
            tone: 'amber' as const,
          },
          {
            key: 'audit' as const,
            label: '稽核紀錄',
            icon: 'receipt' as const,
            tone: 'slate' as const,
          },
        ]
      : []),
  ]

  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-5">
      {section ? (
        <header className="flex items-center gap-1.5 border-b border-border pb-3">
          <Button
            variant="ghost"
            size="icon"
            nativeButton={false}
            role="link"
            aria-label="返回企業總覽"
            className="size-11"
            render={<Link to="/enterprises/$enterprise" params={{ enterprise: slug }} />}
            onClick={() => setError('')}
          >
            <Icon name="arrow-left" className="size-5" />
          </Button>
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">{data.name}</p>
            <h1 className="text-xl font-semibold tracking-tight">{sectionTitles[section]}</h1>
          </div>
        </header>
      ) : (
        <header className="flex items-center gap-4 border-b border-border pb-4">
          <IconTile name="globe" tone="blue" className="size-14 rounded-2xl [&>svg]:size-7" />
          <div className="grid min-w-0 gap-0.5">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{data.name}</h1>
            <p className="text-xs text-muted-foreground">
              /enterprises/{slug} · {data.admin ? '企業擁有者' : '企業成員'}
            </p>
          </div>
        </header>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {section === null && (
        <section
          aria-label="企業功能"
          className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border"
        >
          {menuRows.map((item, idx) => (
            <div key={item.key}>
              {idx > 0 && <Separator inset />}
              <Button
                variant="ghost"
                nativeButton={false}
                role="link"
                render={
                  <Link
                    to="/enterprises/$enterprise"
                    params={{ enterprise: slug }}
                    search={{ section: item.key }}
                  />
                }
                className="h-14 w-full justify-between rounded-none px-4 font-normal hover:bg-muted/50"
              >
                <span className="flex items-center gap-3.5 text-sm font-medium">
                  <IconTile name={item.icon} tone={item.tone} />
                  <span>{item.label}</span>
                  {item.hint && (
                    <span className="text-xs font-normal text-muted-foreground">{item.hint}</span>
                  )}
                </span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                  {item.count !== undefined && <span>{item.count}</span>}
                  <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
                </span>
              </Button>
            </div>
          ))}
        </section>
      )}

      {section === 'repos' && (
        <section className="grid gap-3">
          {internalRepos.length > 0 ? (
            <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              <ItemGroup className="gap-0">
                {internalRepos.map((repo, idx) => (
                  <div key={repo.owner + '/' + repo.name}>
                    {idx > 0 && <Separator inset />}
                    <Item
                      render={
                        <Link to="/$owner/$repo" params={{ owner: repo.owner, repo: repo.name }} />
                      }
                      className="min-h-14 rounded-none px-4"
                    >
                      <IconTile name="book" tone="zinc" />
                      <ItemContent>
                        <ItemTitle>
                          {repo.owner}/{repo.name}
                        </ItemTitle>
                        <ItemDescription>
                          {repo.description || '企業內共用儲存庫 · 唯讀'}
                        </ItemDescription>
                      </ItemContent>
                      <Icon name="chevron-right" className="text-muted-foreground/70" />
                    </Item>
                  </div>
                ))}
              </ItemGroup>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              目前沒有可檢視的企業內部儲存庫。當所屬組織將儲存庫可見度切換為「企業內可見」時，所屬組織成員即可在此瀏覽。
            </p>
          )}
        </section>
      )}

      {section === 'orgs' && (
        <section className="grid gap-3">
          {data.links.length > 0 ? (
            <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              {data.links.map((l) => (
                <div
                  key={l.org}
                  className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                >
                  <Link
                    to="/$owner"
                    params={{ owner: l.org }}
                    className="font-medium text-foreground hover:underline"
                  >
                    /{l.org}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      · {l.active ? '已歸屬' : '待核准'}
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
                    {(data.admin || !l.active) &&
                      (pendingDetach === l.org ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() =>
                              void act({ action: 'detach', org: l.org, id: l.id ?? '' })
                            }
                          >
                            {l.active ? '確認解除' : '確認取消'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setPendingDetach(null)}
                          >
                            返回
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPendingDetach(l.org)}
                        >
                          {l.active ? '解除歸屬' : '取消申請'}
                        </Button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              尚無關聯組織。請由組織擁有者於「企業 → 申請組織歸屬」送出申請。
            </p>
          )}
        </section>
      )}

      {section === 'teams' && (
        <section className="grid gap-4">
          {data.admin && (
            <form
              className="grid gap-2 sm:grid-cols-[1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                const name = formValue(form, 'team').toLowerCase()
                if (!name) return
                void act({ action: 'createTeam', team: name }).then(() => form.reset())
              }}
            >
              <Input name="team" required placeholder="新企業團隊代號（英數與連字號）" />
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
            <div className="grid gap-3 border-t border-border pt-4 text-sm">
              <strong className="font-semibold tabular-nums">
                {team} · 團隊成員（{roster.length}）
              </strong>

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

              {roster.length > 0 ? (
                <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
                  {roster.map((m) => (
                    <div
                      key={m.org + ':' + m.user}
                      className="flex min-h-12 items-center justify-between gap-2 px-4 py-2"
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
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">尚無成員。</p>
              )}
            </div>
          )}
        </section>
      )}

      {section === 'owners' && (
        <section className="grid gap-4">
          {data.admin ? (
            <>
              <form
                className="grid gap-2 sm:grid-cols-[1fr_auto]"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  const target = formValue(form, 'target')
                  if (!target) return
                  void act({ action: 'addOwner', target }).then(() => form.reset())
                }}
              >
                <Input name="target" required placeholder="輸入帳號 @handle 或帳號 ID 新增擁有者" />
                <Button type="submit" size="sm">
                  新增擁有者
                </Button>
              </form>

              {owners.length > 0 ? (
                <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
                  {owners.map((owner) => (
                    <div
                      key={owner.user}
                      className="flex min-h-12 items-center justify-between gap-2 px-4 py-2"
                    >
                      <span className="text-sm font-medium">{owner.label}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={owners.length <= 1}
                        onClick={() => void act({ action: 'removeOwner', target: owner.user })}
                      >
                        移除
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">尚無擁有者資料。</p>
              )}
              {owners.length <= 1 && (
                <p className="text-xs text-muted-foreground">
                  企業至少須保留一名擁有者，新增其他擁有者後才能移除目前擁有者。
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">只有企業擁有者可管理擁有者名單。</p>
          )}
        </section>
      )}

      {section === 'policies' && (
        <section className="grid gap-4">
          {data.admin ? (
            <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div className="grid gap-0.5">
                  <span className="font-medium">允許企業內可見儲存庫</span>
                  <span className="text-xs text-muted-foreground">
                    關閉後立即停用內部儲存庫建立與跨組織唯讀存取。
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={data.policy?.allowInternalRepositories !== false ? 'outline' : 'default'}
                  disabled={busy}
                  onClick={() =>
                    void act({
                      action: 'policy',
                      allowInternalRepositories: data.policy?.allowInternalRepositories === false,
                    })
                  }
                >
                  {data.policy?.allowInternalRepositories !== false
                    ? '已允許（停用）'
                    : '已停用（允許）'}
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div className="grid gap-0.5">
                  <span className="font-medium">允許外部協作者</span>
                  <span className="text-xs text-muted-foreground">
                    關閉後組織儲存庫不得授予非成員直接存取權。
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={data.policy?.allowOutsideCollaborators !== false ? 'outline' : 'default'}
                  disabled={busy}
                  onClick={() =>
                    void act({
                      action: 'policy',
                      allowOutsideCollaborators: data.policy?.allowOutsideCollaborators === false,
                    })
                  }
                >
                  {data.policy?.allowOutsideCollaborators !== false
                    ? '已允許（停用）'
                    : '已停用（允許）'}
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div className="grid gap-0.5">
                  <span className="font-medium">組織預設儲存庫權限上限</span>
                  <span className="text-xs text-muted-foreground">
                    下屬組織的預設成員權限將受此上限約束。
                  </span>
                </div>
                <NativeSelect
                  value={data.policy?.maxBasePermission ?? 'write'}
                  disabled={busy}
                  onChange={(event) =>
                    void act({
                      action: 'policy',
                      maxBasePermission: event.target.value,
                    })
                  }
                >
                  <NativeSelectOption value="none">無預設權限</NativeSelectOption>
                  <NativeSelectOption value="read">唯讀上限</NativeSelectOption>
                  <NativeSelectOption value="write">寫入上限</NativeSelectOption>
                </NativeSelect>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">只有企業擁有者可修改治理政策。</p>
          )}
        </section>
      )}

      {section === 'audit' && (
        <section className="grid gap-3">
          {data.admin ? (
            <>
              <div className="flex items-center justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={auditLoading}
                  onClick={() => void refreshAudit()}
                >
                  <Icon name="refresh-cw" className="size-3.5" />
                  重新整理
                </Button>
              </div>
              {auditEntries && auditEntries.length > 0 ? (
                <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
                  {auditEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                    >
                      <div className="grid min-w-0 gap-0.5">
                        <span className="font-medium">
                          {auditActionLabels[entry.action] ?? entry.action}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {entry.actorLabel} · {entry.targetId}
                          {entry.summary.org ? ` · /${String(entry.summary.org)}` : ''}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatRelativeAge(entry.occurredAtMs)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                !auditLoading && (
                  <p className="text-sm text-muted-foreground">目前尚無任何企業治理稽核紀錄。</p>
                )
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">只有企業擁有者可檢視稽核紀錄。</p>
          )}
        </section>
      )}
    </fieldset>
  )
}
