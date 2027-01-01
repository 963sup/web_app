import { readCandidates } from '../application/enterprise-workspace.dtos'
import type {
  EnterpriseAuditEntry,
  EnterpriseDetailView,
  EnterpriseRosterMember,
  EnterpriseTeamCandidate,
} from '../application/enterprise-workspace.dtos'
import { formatRelativeAge } from '@/interfaces/shadcn/format'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { RequiredText, formValue, submitForm } from '@/interfaces/shadcn/input'
import { MenuRow, row } from '@/interfaces/shadcn/result-group'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'
import { ConfirmAction } from '@/interfaces/shadcn/sheet'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'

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
  onLoadCandidates: (team: string, org: string) => Promise<unknown>
  onLoadAudit: () => Promise<Array<EnterpriseAuditEntry>>
}) {
  const internalRepos = data.internalRepos ?? []
  const owners = data.owners ?? []
  const pendingCount = data.links.filter((l) => !l.active).length
  const audit = useQuery({
    queryKey: ['workspace', 'enterprise-audit', slug, data.admin],
    queryFn: onLoadAudit,
    enabled: section === 'audit' && data.admin,
  })
  const { mutate: act, isPending: busy, isError, reset } = useMutation({ mutationFn: onMutate })
  const { data: auditEntries, isFetching: auditLoading } = audit
  function menuEntry(
    key: EnterpriseSection,
    icon: IconName,
    tone: IconTone,
    count?: number,
    hint?: string,
  ) {
    return (
      <Link
        className={row}
        to="/enterprises/$enterprise"
        params={{ enterprise: slug }}
        search={{ section: key }}
      >
        <MenuRow label={sectionTitles[key]} {...{ icon, tone, count, hint }} />
      </Link>
    )
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-5">
      {section ? (
        <header className="flex items-center gap-1.5 border-b border-border pb-3">
          <Link
            className="grid size-11 place-items-center rounded-lg hover:bg-muted"
            aria-label="返回企業總覽"
            to="/enterprises/$enterprise"
            params={{ enterprise: slug }}
            onClick={() => reset()}
          >
            <Icon name="arrow-left" className="size-5" />
          </Link>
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
              {data.name.toLowerCase() !== slug.toLowerCase() && slug + ' · '}
              {data.admin ? '企業擁有者' : '企業成員'}
            </p>
          </div>
        </header>
      )}

      {isError && (
        <p role="alert" className="text-sm text-destructive">
          無法完成操作，請確認代號、申請狀態與管理權限。
        </p>
      )}

      {section === null && (
        <section aria-label="企業功能" className="divide-y rounded-xl border bg-card">
          {menuEntry('repos', 'book', 'zinc', internalRepos.length)}
          {menuEntry(
            'orgs',
            'building',
            'amber',
            data.links.length,
            pendingCount ? pendingCount + ' 待核准' : undefined,
          )}
          {menuEntry('teams', 'users', 'blue', data.teams.length)}
          {data.admin && (
            <>
              {menuEntry('owners', 'lock', 'violet', owners.length)}
              {menuEntry('policies', 'settings', 'amber')}
              {menuEntry('audit', 'receipt', 'slate')}
            </>
          )}
        </section>
      )}
      {section === 'repos' && (
        <section className="grid gap-3">
          {internalRepos.length > 0 ? (
            <div className="divide-y rounded-xl border bg-card">
              {internalRepos.map(({ owner, name, description }) => (
                <Link
                  className={row}
                  key={owner + '/' + name}
                  to="/$owner/$repo"
                  params={{ owner, repo: name }}
                >
                  <MenuRow
                    icon="book"
                    tone="zinc"
                    label={owner + '/' + name}
                    hint={description || '企業內共用儲存庫 · 唯讀'}
                  />
                </Link>
              ))}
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
              {[...data.links]
                .sort((a, b) => Number(a.active) - Number(b.active))
                .map((l) => (
                  <div
                    key={l.org}
                    className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                  >
                    <Link
                      to="/$owner"
                      params={{ owner: l.org }}
                      className="font-medium text-foreground hover:underline"
                    >
                      {l.org}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        · {l.active ? '已歸屬' : '待核准'}
                      </span>
                    </Link>
                    <div className="flex items-center gap-2">
                      {l.canApprove && (
                        <Button
                          size="sm"
                          onClick={() => act({ action: 'approve', org: l.org, id: l.id ?? '' })}
                        >
                          核准歸屬
                        </Button>
                      )}
                      {l.canDetach && (
                        <ConfirmAction
                          key={l.id}
                          label={l.active ? '解除歸屬' : '取消申請'}
                          subject={
                            l.active
                              ? l.org +
                                ' 將離開 ' +
                                data.name +
                                '。該組織的儲存庫將轉為私人，並撤銷企業團隊授權及相關成員席位。'
                              : '取消 ' + l.org + ' 加入 ' + data.name + ' 的申請，之後須重新申請。'
                          }
                          cancel={l.active ? '保留歸屬' : '保留申請'}
                          disabled={busy}
                          confirm={() => act({ action: 'detach', org: l.org, id: l.id ?? '' })}
                        />
                      )}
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
        <EnterpriseTeams {...{ data, slug, act, onLoadRoster, onLoadCandidates }} />
      )}
      {!data.admin && (section === 'owners' || section === 'audit' || section === 'policies') && (
        <p role="alert">只有企業擁有者可使用此功能。</p>
      )}
      {section === 'owners' && data.admin && (
        <section className="grid gap-4">
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={submitForm((form) => {
              const target = formValue(form, 'target')
              if (!target) return
              act({ action: 'addOwner', target }, { onSuccess: () => form.reset() })
            })}
          >
            <RequiredText label="新增擁有者" name="target" placeholder="@handle 或帳號 ID" />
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
                  <ConfirmAction
                    label="移除"
                    subject={owner.label + ' 將失去 ' + data.name + ' 的企業管理權限。'}
                    disabled={busy || !owner.canRemove}
                    confirm={() => act({ action: 'removeOwner', target: owner.user })}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">尚無擁有者資料。</p>
          )}
          {owners.some((owner) => !owner.canRemove) && (
            <p className="text-xs text-muted-foreground">企業至少須保留一名有效擁有者。</p>
          )}
        </section>
      )}

      {section === 'policies' &&
        data.admin &&
        (data.policy ? (
          <Policy key={JSON.stringify(data.policy)} policy={data.policy} save={act} />
        ) : (
          <p role="alert">無法讀取目前政策，請重新整理。</p>
        ))}
      {section === 'audit' && data.admin && (
        <section className="grid gap-3">
          <Button
            className="justify-self-end"
            size="sm"
            variant="outline"
            disabled={auditLoading}
            onClick={() => void audit.refetch()}
          >
            <Icon name="refresh-cw" className="size-3.5" />
            重新整理
          </Button>
          {audit.isError ? (
            <p role="alert">無法載入稽核紀錄。</p>
          ) : auditEntries && auditEntries.length > 0 ? (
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
                      {entry.summary.org ? ` · 組織 ${String(entry.summary.org)}` : ''}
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
        </section>
      )}
    </fieldset>
  )
}

function Policy({
  policy,
  save,
}: {
  policy: NonNullable<EnterpriseDetailView['policy']>
  save: (payload: Record<string, string | boolean>) => void
}) {
  const [draft, set] = useState(policy)
  function option(key: keyof typeof policy, title: string, hint?: string) {
    const permission = key === 'maxBasePermission'
    return (
      <label className="grid gap-1">
        <span className="font-medium">{title}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        <NativeSelect
          className="w-full [&_select]:h-11"
          aria-label={title}
          value={String(draft[key])}
          onChange={({ target: { value } }) =>
            set({ ...draft, [key]: permission ? value : value === 'true' })
          }
        >
          {permission ? (
            <>
              {selectOption('none', '無預設權限')}
              {selectOption('read', '唯讀上限')}
              {selectOption('write', '寫入上限')}
            </>
          ) : (
            <>
              {selectOption('true', '允許')}
              {selectOption('false', '禁止')}
            </>
          )}
        </NativeSelect>
      </label>
    )
  }
  const changes = Object.entries(draft).filter(([k, v]) => policy[k as keyof typeof policy] !== v)
  return (
    <form
      className="grid gap-5 text-sm"
      onSubmit={submitForm(() => {
        if (changes.length) save({ action: 'policy', ...Object.fromEntries(changes) })
      })}
    >
      {option(
        'allowInternalRepositories',
        '企業內共享儲存庫',
        '禁止後，無法建立內部儲存庫，跨組織唯讀存取也會停用。',
      )}
      {option(
        'allowOutsideCollaborators',
        '外部協作者',
        '禁止後，組織儲存庫不能直接授權給非成員。',
      )}
      {option('maxBasePermission', '組織預設儲存庫權限上限')}
      <div className="flex gap-2">
        <Button type="submit" disabled={!changes.length}>
          儲存政策{changes.length ? '（' + changes.length + ' 項）' : ''}
        </Button>
        {!!changes.length && (
          <Button variant="ghost" onClick={() => set(policy)}>
            取消
          </Button>
        )}
      </div>
    </form>
  )
}
function EnterpriseTeams({
  slug,
  data,
  act,
  onLoadRoster,
  onLoadCandidates,
}: {
  slug: string
  data: EnterpriseDetailView
  act: (payload: Record<string, string | boolean>, options: { onSuccess: () => void }) => void
  onLoadRoster: (team: string) => Promise<Array<EnterpriseRosterMember>>
  onLoadCandidates: (team: string, org: string) => Promise<unknown>
}) {
  const [team, setTeam] = useState('')
  const [memberOrg, setMemberOrg] = useState('')
  const activeOrgs = data.links.filter((l) => l.active)
  const members = useQuery({
    queryKey: ['workspace', 'enterprise-roster', slug, team, data.admin],
    queryFn: () => onLoadRoster(team),
    enabled: !!team,
  })
  const people = useQuery<Array<EnterpriseTeamCandidate>>({
    queryKey: ['workspace', 'enterprise-candidates', slug, team, memberOrg, data.admin],
    enabled: data.admin && !!team && !!memberOrg,
    queryFn: async () => {
      const rows = await onLoadCandidates(team, memberOrg)
      if (!readCandidates(rows)) throw Error('Invalid candidates')
      return rows
    },
  })
  function updateTeam(payload: Record<string, string | boolean>) {
    act(payload, { onSuccess: () => setMemberOrg('') })
  }
  const busy = members.isFetching || people.isFetching
  const roster = members.data ?? []
  const candidates = people.data ?? []
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <p className="text-sm text-muted-foreground">
        企業團隊跨組織協作，不設上下級或編制。來源組織脫離企業後，對應成員的企業團隊授權即失效。
      </p>
      {data.admin && (
        <form
          className="grid gap-2 sm:grid-cols-[1fr_auto]"
          onSubmit={submitForm((form) => {
            const name = formValue(form, 'team').toLowerCase()
            if (!name) return
            act({ action: 'createTeam', team: name }, { onSuccess: () => form.reset() })
          })}
        >
          <RequiredText label="新企業團隊代號" name="team" placeholder="英數與連字號" />
          <Button type="submit" size="sm">
            建立企業團隊
          </Button>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {data.teams.map((t) => (
          <Button
            key={t}
            size="sm"
            variant={t === team ? 'default' : 'outline'}
            onClick={() => {
              setTeam(t)
              setMemberOrg('')
              if (team === t) void members.refetch()
            }}
          >
            {t}
          </Button>
        ))}
        {!data.teams.length && <p className="text-sm text-muted-foreground">尚無企業團隊。</p>}
      </div>

      {(members.isError || people.isError) && (
        <p role="alert">
          無法載入{members.isError ? '團隊' : '可加入的'}成員。
          <Button onClick={() => void (members.isError ? members : people).refetch()}>重試</Button>
        </p>
      )}
      {team && members.isSuccess && (
        <div className="grid gap-3 border-t border-border pt-4 text-sm">
          <strong className="font-semibold tabular-nums">
            {team} · 團隊成員（{roster.length}）
          </strong>

          {data.admin && (
            <form
              className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
              onSubmit={submitForm((form) => {
                updateTeam({
                  action: 'add',
                  team,
                  org: formValue(form, 'org'),
                  target: formValue(form, 'target'),
                })
              })}
            >
              <NativeSelect
                name="org"
                aria-label="成員所屬組織"
                required
                value={memberOrg}
                onChange={(event) => setMemberOrg(event.target.value)}
              >
                <NativeSelectOption value="">選擇組織</NativeSelectOption>
                {activeOrgs.map((l) => selectOption(l.org))}
              </NativeSelect>
              <NativeSelect
                name="target"
                aria-label="選擇企業成員"
                required
                defaultValue=""
                disabled={!memberOrg || !candidates.length}
              >
                <NativeSelectOption value="">選擇成員</NativeSelectOption>
                {candidates.map((c) => selectOption(c.user, c.label))}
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
                    <ConfirmAction
                      label="移出"
                      subject={'將 ' + (m.label ?? m.user) + ' 從企業團隊 ' + team + ' 移出。'}
                      disabled={busy}
                      confirm={() =>
                        updateTeam({ action: 'drop', team, org: m.org, target: m.user })
                      }
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">尚無成員。</p>
          )}
        </div>
      )}
    </fieldset>
  )
}
