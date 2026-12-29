import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Separator } from '@/interfaces/shadcn/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/interfaces/shadcn/sheet'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'

export type RepoDetailView = {
  ownerHandle: string
  ownerKind: 'personal' | 'organization'
  name: string
  description: string
  permission: 'read' | 'write' | 'admin'
  visibility: 'internal' | 'private'
  affiliated: boolean
  grantChoices: { teams: Array<string>; enterpriseTeams: Array<string> }
  grants: Array<{ type: string; target: string; label: string; level: string }>
  canWrite: boolean
  canAdmin: boolean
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
  counts,
  subscriptionSlot,
  onMutate,
}: {
  data: RepoDetailView
  section?: 'settings' | null
  counts?: { issues?: number; discussions?: number; projects?: number }
  subscriptionSlot?: ReactNode
  onMutate: (payload: Record<string, string | number | undefined>) => Promise<void>
}) {
  const [createOpen, setCreateOpen] = useState(false)
  const [grantType, setGrantType] = useState('grant')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const canManage = data.canWrite || data.canAdmin

  async function act(payload: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await onMutate(payload)
    } catch {
      setNote('操作失敗，請確認對象 @handle 或權限設定。')
    } finally {
      setBusy(false)
    }
  }

  if (section === 'settings') {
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
            <h1 className="text-xl font-semibold tracking-tight">權限與設定</h1>
          </div>
        </header>

        {note && (
          <p role="alert" className="text-sm text-destructive">
            {note}
          </p>
        )}

        <section className="grid gap-3 border-b border-border pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              權限：{permissionLabels[data.permission] ?? data.permission} · 可見度：
              {data.visibility === 'internal' ? '企業內可見' : '私有'}
            </span>
            {data.canAdmin && data.ownerKind === 'organization' && data.affiliated && (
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
          {data.canWrite && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void act({ action: 'edit', description: formValue(e.currentTarget, 'description') })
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

        {data.canAdmin && (
          <section className="grid gap-3">
            <h2 className="text-sm font-semibold">協作權限授權</h2>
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
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      className="shrink-0 text-destructive hover:text-destructive"
                      onClick={() =>
                        void act({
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
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                void act({
                  action: formValue(form, 'grantType'),
                  target: formValue(form, 'target'),
                  level: formValue(form, 'level'),
                })
                form.reset()
              }}
            >
              <NativeSelect
                name="grantType"
                value={grantType}
                onChange={(event) => setGrantType(event.target.value)}
              >
                <NativeSelectOption value="grant">個人（@handle 或 UUID）</NativeSelectOption>
                {data.ownerKind === 'organization' && (
                  <NativeSelectOption value="team">組織團隊</NativeSelectOption>
                )}
                {data.affiliated && (
                  <NativeSelectOption value="enterpriseTeam">企業團隊</NativeSelectOption>
                )}
              </NativeSelect>
              {grantType === 'grant' ? (
                <Input
                  key="person"
                  name="target"
                  required
                  placeholder="協作者 @handle"
                  className="min-w-0 flex-1"
                />
              ) : (
                <NativeSelect
                  key={grantType}
                  name="target"
                  required
                  defaultValue=""
                  aria-label="選擇授權團隊"
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇團隊</NativeSelectOption>
                  {(grantType === 'team'
                    ? data.grantChoices.teams
                    : data.grantChoices.enterpriseTeams
                  ).map((team) => (
                    <NativeSelectOption key={team} value={team}>
                      {team}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
              <NativeSelect name="level">
                <NativeSelectOption value="read">讀取</NativeSelectOption>
                <NativeSelectOption value="write">寫入</NativeSelectOption>
              </NativeSelect>
              <Button type="submit" size="sm" disabled={busy}>
                授權
              </Button>
            </form>
          </section>
        )}
      </div>
    )
  }

  const menuRows: ReadonlyArray<{
    key: 'issues' | 'discussions' | 'projects' | 'settings'
    label: string
    icon: IconName
    tone: IconTone
    count?: number
  }> = [
    { key: 'issues', label: '議題', icon: 'circle-dot', tone: 'emerald', count: counts?.issues },
    {
      key: 'discussions',
      label: '討論',
      icon: 'message-square',
      tone: 'violet',
      count: counts?.discussions,
    },
    { key: 'projects', label: '專案', icon: 'folder', tone: 'slate', count: counts?.projects },
    ...(canManage
      ? ([{ key: 'settings', label: '權限與設定', icon: 'settings', tone: 'zinc' }] as const)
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

        <div className="flex items-center gap-0.5">
          <Sheet open={createOpen} onOpenChange={setCreateOpen}>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="快速前往"
                  className="size-11 text-muted-foreground hover:text-foreground"
                />
              }
            >
              <Icon name="plus" className="size-5" />
            </SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>快速前往</SheetTitle>
                <SheetDescription>
                  {data.ownerHandle}/{data.name}
                </SheetDescription>
              </SheetHeader>
              <div className="grid px-2 pb-4">
                <Item
                  size="sm"
                  className="min-h-13 rounded-none"
                  render={
                    <Link
                      to="/$owner/$repo/issues"
                      params={{ owner: data.ownerHandle, repo: data.name }}
                      onClick={() => setCreateOpen(false)}
                    />
                  }
                >
                  <IconTile name="circle-dot" tone="emerald" />
                  <ItemContent>
                    <ItemTitle>議題</ItemTitle>
                    <ItemDescription>檢視或新增議題</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
                <Separator />
                <Item
                  size="sm"
                  className="min-h-13 rounded-none"
                  render={
                    <Link
                      to="/$owner/$repo/discussions"
                      params={{ owner: data.ownerHandle, repo: data.name }}
                      onClick={() => setCreateOpen(false)}
                    />
                  }
                >
                  <IconTile name="message-square" tone="violet" />
                  <ItemContent>
                    <ItemTitle>討論</ItemTitle>
                    <ItemDescription>檢視或發起討論</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
                <Separator />
                <Item
                  size="sm"
                  className="min-h-13 rounded-none"
                  render={
                    <Link
                      to="/$owner/$repo/projects"
                      params={{ owner: data.ownerHandle, repo: data.name }}
                      onClick={() => setCreateOpen(false)}
                    />
                  }
                >
                  <IconTile name="folder" tone="slate" />
                  <ItemContent>
                    <ItemTitle>專案</ItemTitle>
                    <ItemDescription>檢視或建立看板專案</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
              </div>
            </SheetContent>
          </Sheet>

          {canManage && (
            <Button
              variant="ghost"
              size="icon"
              nativeButton={false}
              role="link"
              aria-label="權限與設定"
              className="size-11 text-muted-foreground hover:text-foreground"
              render={
                <Link
                  to="/$owner/$repo"
                  params={{ owner: data.ownerHandle, repo: data.name }}
                  search={{ section: 'settings' }}
                />
              }
            >
              <Icon name="settings" className="size-5" />
            </Button>
          )}
        </div>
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
          <span aria-hidden="true">·</span>
          <span>權限：{permissionLabels[data.permission] ?? data.permission}</span>
        </div>

        {subscriptionSlot && <div className="pt-1">{subscriptionSlot}</div>}
      </section>

      <section
        aria-label="儲存庫功能"
        className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border"
      >
        {menuRows.map((item, idx) => (
          <div key={item.key}>
            {idx > 0 && <Separator className="ml-16" />}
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
                ) : item.key === 'projects' ? (
                  <Link
                    to="/$owner/$repo/projects"
                    params={{ owner: data.ownerHandle, repo: data.name }}
                  />
                ) : (
                  <Link
                    to="/$owner/$repo"
                    params={{ owner: data.ownerHandle, repo: data.name }}
                    search={{ section: 'settings' }}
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
                <span className="truncate font-medium text-foreground">
                  {ownerSlug}/{r.name}
                </span>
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

/** Reusable repository list linking to overview, issues, or discussions. */
export function CollaborationRepoLinks({
  repos,
  target = 'overview',
  flat = false,
}: {
  repos: ReadonlyArray<RepoLinkItem>
  target?: 'overview' | 'issues' | 'discussions'
  flat?: boolean
}) {
  const icon: IconName =
    target === 'issues' ? 'circle-dot' : target === 'discussions' ? 'message-square' : 'book'
  const tone: IconTone =
    target === 'issues' ? 'emerald' : target === 'discussions' ? 'violet' : 'zinc'

  if (flat) {
    return (
      <>
        {repos.map((r, idx) => (
          <div key={r.owner + '/' + r.name}>
            {idx > 0 && <Separator className="ml-16" />}
            <Item
              size="sm"
              className="min-h-14 rounded-none px-4"
              render={
                target === 'issues' ? (
                  <Link to="/$owner/$repo/issues" params={{ owner: r.owner, repo: r.name }} />
                ) : target === 'discussions' ? (
                  <Link to="/$owner/$repo/discussions" params={{ owner: r.owner, repo: r.name }} />
                ) : (
                  <Link to="/$owner/$repo" params={{ owner: r.owner, repo: r.name }} />
                )
              }
            >
              <IconTile name={icon} tone={tone} />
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

  return (
    <ItemGroup className="gap-1.5">
      {repos.map((r) => (
        <Item
          key={r.owner + '/' + r.name}
          variant="outline"
          size="sm"
          render={
            target === 'issues' ? (
              <Link to="/$owner/$repo/issues" params={{ owner: r.owner, repo: r.name }} />
            ) : target === 'discussions' ? (
              <Link to="/$owner/$repo/discussions" params={{ owner: r.owner, repo: r.name }} />
            ) : (
              <Link to="/$owner/$repo" params={{ owner: r.owner, repo: r.name }} />
            )
          }
        >
          <IconTile name={icon} tone={tone} />
          <ItemContent>
            <ItemTitle>
              {r.owner}/{r.name}
            </ItemTitle>
            <ItemDescription>{permissionLabels[r.permission] ?? r.permission}</ItemDescription>
          </ItemContent>
          <Icon name="chevron-right" className="text-muted-foreground" />
        </Item>
      ))}
    </ItemGroup>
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
