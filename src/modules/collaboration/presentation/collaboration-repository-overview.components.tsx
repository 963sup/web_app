import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/interfaces/shadcn/item'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'

export type RepoDetailView = {
  ownerHandle: string
  ownerKind: 'personal' | 'organization'
  name: string
  description: string
  permission: string
  repositoryId?: string
  revision: number
  canTransfer: boolean
  canVisibility: boolean
  base?: string
  sources: Array<{ kind: string; target: string; level: string }>
  visibility: 'internal' | 'private'
  affiliated: boolean
  archived?: boolean
  allowInternalRepositories?: boolean
  allowOutsideCollaborators?: boolean
  grantChoices: {
    members: Array<{ userId: string; label: string }>
    teams: Array<string>
    enterpriseTeams: Array<string>
  }
  grants: Array<{ type: string; target: string; label: string; level: string }>
  canWrite: boolean
  canAdmin: boolean
  starred: boolean
  starCount: number
  subscription: 'watching' | 'participating' | 'ignored' | null
  counts: { issues: number; discussions: number; projects?: number; watchers: number }
}

export type OwnerRepoItem = {
  name: string
  permission: string
}

export type RepoLinkItem = {
  owner: string
  name: string
  permission: string
}

const permissionLabels: Record<string, string> = {
  admin: '管理',
  triage: '分類',
  moderate: '審核',
  maintain: '維護',
  write: '寫入',
  read: '讀取',
}

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function CollaborationRepositoryOverview({
  data,
  section = null,
  subscriptionSlot,
  onMutate,
}: {
  data: RepoDetailView
  section?: 'access' | 'settings' | null
  subscriptionSlot?: ReactNode
  onMutate: (payload: Record<string, string | number | undefined>) => Promise<void>
}) {
  const [change, setChange] = useState<{
    action: string
    target: string
    level?: string
    label?: string
  } | null>(null)
  const organization = data.ownerKind === 'organization'
  const [grantType, setGrantType] = useState<'grant' | 'team' | 'enterpriseTeam' | null>(null)
  const [pendingArchive, setPendingArchive] = useState(false)
  const [pendingTransfer, setPendingTransfer] = useState<{
    targetKind: 'personal' | 'organization'
    targetOwnerId: string
  } | null>(null)
  const [transferKind, setTransferKind] = useState<'personal' | 'organization'>('organization')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const isArchived = Boolean(data.archived)
  const canManage = data.canWrite || data.canAdmin

  async function act(payload: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    setPendingArchive(false)
    setPendingTransfer(null)
    try {
      await onMutate(payload)
    } catch {
      setNote('操作失敗，請重新載入並確認狀態、政策限制、授權對象 或權限設定。')
    } finally {
      setBusy(false)
    }
  }

  function grantButton(type: NonNullable<typeof grantType>, label: string) {
    return (
      <Button
        size="sm"
        variant={grantType === type ? 'default' : 'outline'}
        aria-pressed={grantType === type}
        disabled={busy}
        onClick={() => {
          setChange(null)
          setGrantType(grantType === type ? null : type)
        }}
      >
        {label}
      </Button>
    )
  }
  const canAccess = data.canAdmin && !isArchived
  const accessLabel = organization ? '團隊與成員' : '協作者'
  if (section === 'settings' || (section === 'access' && canAccess)) {
    const roleOptions = (
      organization
        ? ['read', 'triage', 'moderate', 'write', 'maintain', 'admin']
        : ['read', 'write']
    ).map((role) => (
      <NativeSelectOption key={role} value={role}>
        {permissionLabels[role]}
      </NativeSelectOption>
    ))

    return (
      <div className="grid gap-5">
        <header className="flex min-h-11 items-center gap-2 border-b border-border pb-2.5">
          <Button
            variant="ghost"
            size="icon"
            nativeButton={false}
            role="link"
            aria-label="返回儲存庫"
            className="size-11"
            render={
              <Link to="/$owner/$repo" params={{ owner: data.ownerHandle, repo: data.name }} />
            }
            onClick={() => setNote('')}
          >
            <Icon name="arrow-left" className="size-5" />
          </Button>
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">
              {data.ownerHandle}/{data.name}
            </p>
            <h1 className="text-xl font-semibold tracking-tight">
              {section === 'access' ? accessLabel : '設定'}
            </h1>
          </div>
        </header>

        {note && (
          <p role="alert" className="text-sm text-destructive">
            {note}
          </p>
        )}

        {section === 'settings' && (
          <section className="grid gap-3 border-b border-border pb-5">
            {isArchived && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground">
                此儲存庫已封存（唯讀）。解除封存後方可編輯簡介、異動授權或移轉擁有權。
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                權限：{permissionLabels[data.permission] ?? data.permission} · 可見度：
                {data.visibility === 'internal' ? '企業內可見' : '私有'}
                {isArchived ? ' · 已封存' : ''}
              </span>
              {data.canVisibility &&
                !isArchived &&
                data.ownerKind === 'organization' &&
                data.affiliated &&
                (data.allowInternalRepositories !== false || data.visibility === 'internal') && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void act({
                        action: 'visibility',
                        target: data.visibility === 'internal' ? 'private' : 'internal',
                      })
                    }
                  >
                    切換為{data.visibility === 'internal' ? '私有' : '企業內可見'}
                  </Button>
                )}
            </div>
            {data.ownerKind === 'organization' &&
              data.affiliated &&
              data.allowInternalRepositories === false && (
                <p className="text-xs text-muted-foreground">企業政策目前停用企業內可見儲存庫。</p>
              )}
            {data.canWrite && (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void act({
                    action: 'edit',
                    description: formValue(e.currentTarget, 'description'),
                  })
                }}
              >
                <Input
                  name="description"
                  defaultValue={data.description}
                  placeholder="更新儲存庫簡介"
                  className="min-w-0 flex-1"
                />
                <Button type="submit" size="sm" disabled={busy}>
                  儲存
                </Button>
              </form>
            )}
          </section>
        )}

        {section === 'access' && (
          <section className="grid gap-3 border-b border-border pb-5">
            {data.ownerKind === 'organization' && (
              <details className="text-sm">
                <summary className="cursor-pointer py-2">繼承來源 · 基本權限 {data.base}</summary>
                {data.sources.map((s) => (
                  <p key={s.kind + s.target + s.level}>
                    {s.kind === 'team' ? 'Team' : '個人'} · {s.target} · All-repository {s.level}
                  </p>
                ))}
                <Link
                  to="/$owner"
                  params={{ owner: data.ownerHandle }}
                  search={{ section: 'settings' }}
                  className="underline"
                >
                  組織設定
                </Link>
              </details>
            )}
            {change && (
              <section className="rounded-lg border p-3 text-sm">
                <p>
                  {data.name} · {change.label ?? change.target} → {change.level ?? '移除直接授權'}
                  。其他繼承來源維持不變。
                </p>
                {change.level === 'admin' && <p>Admin 可管理本庫存取及政策允許的敏感操作。</p>}
                <Button
                  disabled={busy}
                  onClick={() => {
                    void act({
                      action: change.action,
                      target: change.target,
                      level: change.level,
                      revision: data.revision,
                      repositoryId: data.repositoryId,
                    })
                    setChange(null)
                  }}
                >
                  確認變更
                </Button>{' '}
                <Button variant="outline" onClick={() => setChange(null)}>
                  取消
                </Button>
              </section>
            )}
            {data.ownerKind === 'organization' && data.allowOutsideCollaborators === false && (
              <p className="text-xs text-muted-foreground">企業政策目前禁止授權外部協作者。</p>
            )}
            {data.grants.length > 0 ? (
              <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 text-sm sm:mx-0 sm:rounded-xl sm:border">
                {data.grants.map((g) => (
                  <div
                    key={g.type + ':' + g.target}
                    className="flex min-h-12 items-center justify-between gap-2 px-4 py-2"
                  >
                    <span className="min-w-0 truncate">
                      {g.type} · {g.label} · {permissionLabels[g.level] ?? g.level}
                    </span>
                    <NativeSelect
                      aria-label={'變更 ' + g.label + ' 的角色'}
                      disabled={busy}
                      value={g.level}
                      onChange={(e) =>
                        setChange({
                          action:
                            g.type === 'team'
                              ? 'team'
                              : g.type === 'enterprise'
                                ? 'enterpriseTeam'
                                : 'grant',
                          target: g.target,
                          label: g.label,
                          level: e.target.value,
                        })
                      }
                    >
                      {roleOptions}
                    </NativeSelect>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      className="shrink-0 text-destructive hover:text-destructive"
                      onClick={() =>
                        setChange({
                          label: g.label,
                          action:
                            g.type === 'team'
                              ? 'unteam'
                              : g.type === 'enterprise'
                                ? 'unenterprise'
                                : 'revoke',
                          target: g.target,
                        })
                      }
                    >
                      移除
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">尚無額外授權。</p>
            )}
            <div className="flex flex-wrap gap-2">
              {grantButton('grant', organization ? '添加成員' : '添加協作者')}
              {organization && grantButton('team', '添加團隊')}
              {organization && data.affiliated && grantButton('enterpriseTeam', '添加企業團隊')}
            </div>
            {grantType && (
              <form
                key={grantType}
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  setChange({
                    action: grantType,
                    target: formValue(form, 'target'),
                    label: organization
                      ? form.querySelector<HTMLSelectElement>('select[name=target]')
                          ?.selectedOptions[0]?.text
                      : undefined,
                    level: formValue(form, 'level'),
                  })
                  setGrantType(null)
                }}
              >
                {!organization ? (
                  <Input
                    name="target"
                    required
                    placeholder="協作者 @handle"
                    className="min-w-0 flex-1"
                  />
                ) : (
                  <NativeSelect
                    name="target"
                    required
                    defaultValue=""
                    aria-label={grantType === 'grant' ? '選擇授權成員' : '選擇授權團隊'}
                    className="w-full"
                  >
                    <NativeSelectOption value="">
                      {grantType === 'grant' ? '選擇成員' : '選擇團隊'}
                    </NativeSelectOption>
                    {grantType === 'grant'
                      ? data.grantChoices.members.map(({ userId, label }) => (
                          <NativeSelectOption key={userId} value={userId}>
                            {label}
                          </NativeSelectOption>
                        ))
                      : (grantType === 'team'
                          ? data.grantChoices.teams
                          : data.grantChoices.enterpriseTeams
                        ).map((team) => (
                          <NativeSelectOption key={team} value={team}>
                            {team}
                          </NativeSelectOption>
                        ))}
                  </NativeSelect>
                )}
                <NativeSelect aria-label="儲存庫角色" name="level">
                  {roleOptions}
                </NativeSelect>
                <Button type="submit" size="sm" disabled={busy}>
                  授權
                </Button>
              </form>
            )}
          </section>
        )}

        {section === 'settings' && data.canAdmin && (
          <section className="grid gap-4">
            <h2 className="text-sm font-semibold">生命週期與危險操作</h2>
            {data.canTransfer && !isArchived && (
              <div className="grid gap-2">
                <p className="text-xs text-muted-foreground">
                  移轉擁有權會保留議題、討論與追蹤通知，並清除不相容的舊團隊授權。
                </p>
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const targetOwnerId = formValue(e.currentTarget, 'targetOwnerId')
                    if (!targetOwnerId) return
                    setPendingTransfer({ targetKind: transferKind, targetOwnerId })
                  }}
                >
                  <NativeSelect
                    value={transferKind}
                    onChange={(event) =>
                      setTransferKind(
                        event.target.value === 'personal' ? 'personal' : 'organization',
                      )
                    }
                  >
                    <NativeSelectOption value="organization">組織</NativeSelectOption>
                    <NativeSelectOption value="personal">個人</NativeSelectOption>
                  </NativeSelect>
                  <Input
                    name="targetOwnerId"
                    required
                    placeholder={transferKind === 'organization' ? '目標組織代號' : '目標 @handle'}
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" size="sm" variant="outline" disabled={busy}>
                    移轉
                  </Button>
                </form>
                {pendingTransfer && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span>
                      確認移轉至 {pendingTransfer.targetKind === 'organization' ? '組織 ' : '@'}
                      {pendingTransfer.targetOwnerId}？
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() =>
                        void act({
                          action: 'transfer',
                          targetKind: pendingTransfer.targetKind,
                          targetOwnerId: pendingTransfer.targetOwnerId,
                        })
                      }
                    >
                      確認移轉
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setPendingTransfer(null)}
                    >
                      取消
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="grid gap-0.5">
                <span className="text-sm font-medium">
                  {isArchived ? '解除封存儲存庫' : '封存儲存庫'}
                </span>
                <span className="text-xs text-muted-foreground">
                  {isArchived
                    ? '恢復寫入、授權與議題討論功能。'
                    : '轉為唯讀狀態，封鎖新增與修改操作。'}
                </span>
              </div>
              {pendingArchive ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={isArchived ? 'default' : 'destructive'}
                    disabled={busy}
                    onClick={() => void act({ action: isArchived ? 'unarchive' : 'archive' })}
                  >
                    {isArchived ? '確認解除封存' : '確認封存'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setPendingArchive(false)}
                  >
                    取消
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setPendingArchive(true)}
                >
                  {isArchived ? '解除封存' : '封存'}
                </Button>
              )}
            </div>
          </section>
        )}
      </div>
    )
  }

  const menuRows: ReadonlyArray<{
    key: 'issues' | 'discussions' | 'actions' | 'projects' | 'access' | 'settings'
    label: string
    icon: IconName
    tone: IconTone
    count?: number
  }> = [
    {
      key: 'issues',
      label: '議題',
      icon: 'circle-dot',
      tone: 'emerald',
      count: data.counts.issues,
    },
    {
      key: 'discussions',
      label: '討論',
      icon: 'message-square',
      tone: 'violet',
      count: data.counts.discussions,
    },
    { key: 'actions', label: 'Actions', icon: 'zap', tone: 'blue' },
    { key: 'projects', label: '專案', icon: 'folder', tone: 'slate', count: data.counts.projects },
    ...(canAccess
      ? ([
          {
            key: 'access',
            label: accessLabel,
            icon: 'users',
            tone: 'blue',
            count: data.grants.length,
          },
        ] as const)
      : []),
    ...(canManage
      ? ([{ key: 'settings', label: '設定', icon: 'settings', tone: 'zinc' }] as const)
      : []),
  ]

  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex min-h-11 items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          role="link"
          aria-label="返回擁有者空間"
          className="size-11"
          render={<Link to="/$owner" params={{ owner: data.ownerHandle }} />}
        >
          <Icon name="arrow-left" className="size-5" />
        </Button>
      </header>

      <section className="grid gap-3 px-0.5">
        <Link
          to="/$owner"
          params={{ owner: data.ownerHandle }}
          className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <Avatar className="size-6">
            <AvatarFallback className="text-[10px] font-semibold">
              {data.ownerHandle.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="truncate font-medium">{data.ownerHandle}</span>
        </Link>

        <h1 className="text-2xl font-bold tracking-tight text-foreground">{data.name}</h1>

        {data.description && <p className="text-sm text-foreground/90">{data.description}</p>}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Icon name={data.visibility === 'internal' ? 'globe' : 'lock'} className="size-3.5" />
            <span>{data.visibility === 'internal' ? '企業內可見' : '私有'}</span>
          </span>
          {isArchived && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-amber-600 dark:text-amber-400">已封存</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>權限：{permissionLabels[data.permission] ?? data.permission}</span>
          <span className="hidden md:inline" aria-hidden="true">
            ·
          </span>
          <Link
            to="/$owner/$repo"
            params={{ owner: data.ownerHandle, repo: data.name }}
            search={{ section: 'watchers' }}
            className="hidden md:inline-flex items-center gap-1 hover:text-foreground hover:underline tabular-nums"
          >
            <Icon name="bell" className="size-3.5" />
            <span className="font-semibold text-foreground">{data.counts.watchers}</span> 追蹤通知
          </Link>
        </div>

        <Button
          variant="outline"
          aria-pressed={data.starred}
          disabled={busy}
          onClick={() => act({ action: 'star' })}
        >
          {data.starred ? '★ 取消加星' : '☆ 加星'} {data.starCount}
        </Button>
        {note && <p role="alert">{note}</p>}
        {subscriptionSlot && <div className="pt-1">{subscriptionSlot}</div>}
      </section>

      <section
        aria-label="儲存庫功能"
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
                item.key === 'issues' ? (
                  <Link
                    to="/$owner/$repo/issues"
                    params={{ owner: data.ownerHandle, repo: data.name }}
                  />
                ) : item.key === 'discussions' ? (
                  <Link
                    to="/$owner/$repo/discussions"
                    params={{ owner: data.ownerHandle, repo: data.name }}
                  />
                ) : item.key === 'actions' ? (
                  <Link
                    to="/$owner/$repo/actions"
                    params={{ owner: data.ownerHandle, repo: data.name }}
                  />
                ) : item.key === 'projects' ? (
                  <Link
                    to="/$owner/$repo/projects"
                    params={{ owner: data.ownerHandle, repo: data.name }}
                  />
                ) : (
                  <Link
                    to="/$owner/$repo"
                    params={{ owner: data.ownerHandle, repo: data.name }}
                    search={{ section: item.key }}
                  />
                )
              }
              className="h-14 w-full justify-between rounded-none px-4 font-normal hover:bg-muted/50"
            >
              <span className="flex items-center gap-3.5 text-sm font-medium">
                <IconTile name={item.icon} tone={item.tone} />
                <span>{item.label}</span>
              </span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                {item.count !== undefined && <span>{item.count}</span>}
                <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
              </span>
            </Button>
          </div>
        ))}
      </section>
    </div>
  )
}

export function CollaborationOwnerReposSection({
  ownerSlug,
  repos,
  canCreate,
  busy,
  onCreate,
}: {
  ownerSlug: string
  repos: ReadonlyArray<OwnerRepoItem>
  canCreate: boolean
  busy: boolean
  onCreate: (repo: string) => void
}) {
  return (
    <section className="grid gap-4">
      {repos.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {repos.map((r) => (
            <Link
              key={r.name}
              to="/$owner/$repo"
              params={{ owner: ownerSlug, repo: r.name }}
              className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted/50"
            >
              <span className="flex min-w-0 items-center gap-3">
                <IconTile name="book" tone="zinc" />
                <span className="truncate font-medium text-foreground">{r.name}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                <span>{permissionLabels[r.permission] ?? r.permission}</span>
                <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">尚無儲存庫。</p>
      )}
      {canCreate && (
        <form
          className="grid gap-2 sm:grid-cols-[1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            onCreate(formValue(form, 'repo'))
            form.reset()
          }}
        >
          <Input name="repo" required placeholder="新儲存庫名稱（如 core-api）" />
          <Button type="submit" disabled={busy}>
            建立儲存庫
          </Button>
        </form>
      )}
    </section>
  )
}

/** Reusable flat hairline repository list linking to repository overview. */
export function CollaborationRepoLinks({ repos }: { repos: ReadonlyArray<RepoLinkItem> }) {
  return (
    <>
      {repos.map((r, idx) => (
        <div key={r.owner + '/' + r.name}>
          {idx > 0 && <Separator inset />}
          <Item
            size="sm"
            className="min-h-14 rounded-none px-4"
            render={<Link to="/$owner/$repo" params={{ owner: r.owner, repo: r.name }} />}
          >
            <IconTile name="book" tone="zinc" />
            <ItemContent>
              <ItemTitle>
                {r.owner}/{r.name}
              </ItemTitle>
              <ItemDescription>{permissionLabels[r.permission] ?? r.permission}</ItemDescription>
            </ItemContent>
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
        </div>
      ))}
    </>
  )
}

/** Personal repository quick-create form owned by collaboration presentation. */
export function CollaborationPersonalRepoForm({
  busy,
  onCreate,
}: {
  busy: boolean
  onCreate: (repo: string) => void
}) {
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1fr_auto]"
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        const repo = formValue(form, 'repo')
        if (!repo) return
        onCreate(repo)
        form.reset()
      }}
    >
      <Input name="repo" required maxLength={100} placeholder="建立個人私人儲存庫名稱" />
      <Button type="submit" disabled={busy}>
        建立儲存庫
      </Button>
    </form>
  )
}
