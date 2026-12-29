import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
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
    <div className="grid gap-4">
      <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            權限：{data.permission} · 可見度：{data.visibility}
          </span>
          {data.canAdmin && data.ownerKind === 'organization' && data.affiliated && (
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                void act({
                  action: 'visibility',
                  target: data.visibility === 'internal' ? 'private' : 'internal',
                })
              }
              className="rounded border border-border px-2.5 py-1 text-foreground hover:bg-muted"
            >
              切換為 {data.visibility === 'internal' ? 'private' : 'internal'}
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
              className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
            />
            <Button
              type="submit"
              disabled={busy}
              className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
              儲存
            </Button>
          </form>
        )}
      </section>

      {note && <p className="text-sm text-amber-300">{note}</p>}

      {data.canAdmin && (
        <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
          <h2 className="font-semibold">協作權限授權</h2>
          <div className="grid gap-2 text-sm">
            {data.grants.map((g) => (
              <div
                key={g.type + ':' + g.target}
                className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2"
              >
                <span>
                  {g.type} · {g.label} ({g.level})
                </span>
                <Button
                  type="button"
                  disabled={busy}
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
                  className="text-xs text-rose-300 hover:underline"
                >
                  移除
                </Button>
              </div>
            ))}
            {!data.grants.length && <p className="text-sm text-muted-foreground">尚無額外授權。</p>}
          </div>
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
            <NativeSelect
              name="level"
              className="rounded border border-border bg-background px-2 py-1.5 text-sm"
            >
              <NativeSelectOption value="read">read</NativeSelectOption>
              <NativeSelectOption value="write">write</NativeSelectOption>
            </NativeSelect>
            <Button
              type="submit"
              disabled={busy}
              className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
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
    <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold">儲存庫 Repositories</h2>
      <div className="grid gap-2">
        {repos.map((r) => (
          <Link
            key={r.name}
            to="/$owner/$repo"
            params={{ owner: ownerSlug, repo: r.name }}
            className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-sm hover:border-input"
          >
            <span className="font-medium text-sky-300">
              {ownerSlug}/{r.name}
            </span>
            <span className="text-xs text-muted-foreground">
              {permissionLabels[r.permission] ?? r.permission}
            </span>
          </Link>
        ))}
        {!repos.length && <p className="text-sm text-muted-foreground">尚無儲存庫。</p>}
      </div>
      {canCreate && (
        <form
          className="flex flex-wrap gap-2 pt-2"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            onCreate(formValue(form, 'repo'))
            form.reset()
          }}
        >
          <Input
            name="repo"
            required
            placeholder="新儲存庫名稱（如 core-api）"
            className="min-w-44 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
          <Button
            type="submit"
            disabled={busy}
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
          >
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
}: {
  repos: ReadonlyArray<RepoLinkItem>
  target?: 'overview' | 'issues' | 'discussions'
}) {
  const icon: IconName =
    target === 'issues' ? 'circle-dot' : target === 'discussions' ? 'message-square' : 'book'
  const tone: IconTone =
    target === 'issues' ? 'emerald' : target === 'discussions' ? 'violet' : 'zinc'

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
