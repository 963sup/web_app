import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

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
  onMutate,
}: {
  data: RepoDetailView
  onMutate: (payload: Record<string, string | number | undefined>) => Promise<void>
}) {
  const [grantType, setGrantType] = useState('grant')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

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

  return (
    <div className="grid gap-5">
      <section className="grid gap-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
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
        <p className="text-sm text-foreground">{data.description || '尚無簡介。'}</p>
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

      {note && (
        <p role="alert" className="text-sm text-destructive">
          {note}
        </p>
      )}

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
              className="rounded border border-border bg-background px-2 py-1.5 text-sm"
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
