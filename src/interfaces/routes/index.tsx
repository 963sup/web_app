import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Input } from '@/interfaces/shadcn/input'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { loginProof, peekIdentitySession, sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/')({ component: Home })

type OrgEntry = { org: string; role: string }
type RepoEntry = { owner: string; name: string; permission: string }

type HomeSummary = {
  userId: string
  handle: string | null
  organizations: Array<OrgEntry>
  personalRepos: Array<RepoEntry>
  sharedRepos: Array<RepoEntry>
  personalProjects: Array<{ number: number; title: string; closed: boolean }>
  enterprises: Array<string>
}

type DomainKey = 'issues' | 'discussions' | 'projects' | 'repository' | 'enterprise'

const domainLabels: Record<DomainKey, string> = {
  issues: '議題',
  discussions: '討論',
  projects: '專案',
  repository: '儲存庫',
  enterprise: '企業',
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

function RepoLinks({
  repos,
  target = 'overview',
}: {
  repos: Array<RepoEntry>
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

function Home() {
  return (
    <main className="mx-auto grid w-full max-w-5xl min-w-0 gap-6 px-4 py-5 text-foreground sm:px-6 sm:py-6">
      <Login
        initialAccount={peekIdentitySession()}
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => <WorkspaceHub key={account.userId} account={account} />}
      />
    </main>
  )
}

function WorkspaceHub({ account }: { account: LoginAccount }) {
  const { userId } = account
  const { data, loading, reload } = useWorkspace<HomeSummary>('home:' + userId, () =>
    callWorkspace<HomeSummary>({ op: 'home' }),
  )
  const organizations = Array.isArray(data?.organizations) ? data.organizations : []
  const personalRepos = Array.isArray(data?.personalRepos) ? data.personalRepos : []
  const sharedRepos = Array.isArray(data?.sharedRepos) ? data.sharedRepos : []
  const personalProjects = Array.isArray(data?.personalProjects) ? data.personalProjects : []
  const enterprises = Array.isArray(data?.enterprises) ? data.enterprises : []
  const allRepos = [...personalRepos, ...sharedRepos]
  const handle = data?.handle ?? account.handle ?? null
  const selfSlug = handle ?? userId
  const avatarText = handle ? handle.slice(0, 2).toUpperCase() : '我'

  const [section, setSection] = useState<DomainKey | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function mutate(op: Record<string, string>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace(op)
      reload()
    } catch {
      setNote('無法完成操作，請確認代號格式與權限。')
    } finally {
      setBusy(false)
    }
  }

  const ready = !loading && data !== null
  const workItems: ReadonlyArray<{
    key: DomainKey | 'organization'
    label: string
    icon: IconName
    tone: IconTone
    count?: number
    to?: '/organizations'
  }> = [
    { key: 'issues', label: '議題', icon: 'circle-dot', tone: 'emerald' },
    { key: 'discussions', label: '討論', icon: 'message-square', tone: 'violet' },
    {
      key: 'projects',
      label: '專案',
      icon: 'folder',
      tone: 'slate',
      count: ready ? personalProjects.length : undefined,
    },
    {
      key: 'repository',
      label: '儲存庫',
      icon: 'book',
      tone: 'zinc',
      count: ready ? allRepos.length : undefined,
    },
    {
      key: 'organization',
      label: '組織',
      icon: 'building',
      tone: 'amber',
      count: ready ? organizations.length : undefined,
      to: '/organizations',
    },
    {
      key: 'enterprise',
      label: '企業',
      icon: 'globe',
      tone: 'blue',
      count: ready ? enterprises.length : undefined,
    },
  ]

  const hasQuickLinks = organizations.length > 0 || allRepos.length > 0

  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex items-center justify-between gap-3">
        {section ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="返回工作區"
              onClick={() => {
                setSection(null)
                setNote('')
              }}
            >
              <Icon name="arrow-left" className="size-5" />
            </Button>
            <h1 className="text-xl font-semibold tracking-tight">{domainLabels[section]}</h1>
          </div>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">工作區</h1>
        )}

        <Link
          to="/profile"
          aria-label="個人檔案"
          className="inline-flex size-10 items-center justify-center rounded-full transition-opacity hover:opacity-85"
        >
          <Avatar className="size-8">
            <AvatarFallback className="text-xs">{avatarText}</AvatarFallback>
          </Avatar>
        </Link>
      </header>

      {note && (
        <p role="alert" className="text-sm text-destructive">
          {note}
        </p>
      )}

      {section === null && (
        <div
          className={
            hasQuickLinks
              ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start'
              : 'grid gap-6'
          }
        >
          <section aria-label="我的工作" className="grid gap-2">
            <h2 className="px-1 text-sm font-semibold text-foreground">我的工作</h2>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              {workItems.map((item, idx) => {
                const rowContent = (
                  <>
                    <span className="flex items-center gap-3.5 text-sm font-medium">
                      <IconTile name={item.icon} tone={item.tone} />
                      <span>{item.label}</span>
                    </span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                      {item.count !== undefined && <span>{item.count}</span>}
                      <Icon name="chevron-right" className="size-4" />
                    </span>
                  </>
                )
                return (
                  <div key={item.key}>
                    {idx > 0 && <Separator />}
                    {item.to ? (
                      <Button
                        variant="ghost"
                        nativeButton={false}
                        role="link"
                        render={<Link to={item.to} />}
                        className="h-14 w-full justify-between rounded-none px-4 font-normal"
                      >
                        {rowContent}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-14 w-full justify-between rounded-none px-4 font-normal"
                        onClick={() => setSection(item.key as DomainKey)}
                      >
                        {rowContent}
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          {hasQuickLinks && (
            <section aria-label="快速進入" className="grid gap-3">
              <h2 className="px-1 text-sm font-semibold text-foreground">快速進入</h2>
              <div className="grid gap-3">
                {organizations.length > 0 && (
                  <ItemGroup className="gap-1.5">
                    {organizations.map((o) => (
                      <Item
                        key={o.org}
                        variant="outline"
                        size="sm"
                        render={<Link to="/$owner" params={{ owner: o.org }} />}
                      >
                        <IconTile name="building" tone="amber" />
                        <ItemContent>
                          <ItemTitle>/{o.org}</ItemTitle>
                          <ItemDescription>
                            {o.role === 'owner' ? '擁有者' : '成員'}
                          </ItemDescription>
                        </ItemContent>
                        <Icon name="chevron-right" className="text-muted-foreground" />
                      </Item>
                    ))}
                  </ItemGroup>
                )}
                {allRepos.length > 0 && <RepoLinks repos={allRepos} />}
              </div>
            </section>
          )}
        </div>
      )}

      {(section === 'issues' || section === 'discussions') && (
        <section className="grid gap-3">
          {allRepos.length > 0 ? (
            <RepoLinks repos={allRepos} target={section} />
          ) : (
            <p className="text-sm text-muted-foreground">
              尚無儲存庫，請先於「儲存庫」建立後檢視{domainLabels[section]}。
            </p>
          )}
        </section>
      )}

      {section === 'projects' && (
        <section className="grid gap-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">個人與組織專案於各所屬空間管理</p>
            <Link
              to="/$owner"
              params={{ owner: selfSlug }}
              className="text-xs font-medium text-foreground hover:underline"
            >
              管理個人專案 →
            </Link>
          </div>
          {personalProjects.length > 0 ? (
            <ItemGroup className="gap-1.5">
              {personalProjects.map((p) => (
                <Item
                  key={p.number}
                  variant="outline"
                  size="sm"
                  render={
                    <Link
                      to="/users/$owner/projects/$number"
                      params={{ owner: selfSlug, number: String(p.number) }}
                    />
                  }
                >
                  <IconTile name="folder" tone="slate" />
                  <ItemContent>
                    <ItemTitle>
                      #{p.number} {p.title}
                    </ItemTitle>
                    <ItemDescription>{p.closed ? '已關閉' : '進行中'}</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <p className="text-sm text-muted-foreground">尚無個人專案。</p>
          )}
        </section>
      )}

      {section === 'repository' && (
        <section className="grid gap-4">
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              const repo = formValue(form, 'repo')
              if (!repo) return
              void mutate({ op: 'repoAction', owner: selfSlug, action: 'create', repo })
              form.reset()
            }}
          >
            <Input name="repo" required maxLength={100} placeholder="建立個人私人儲存庫名稱" />
            <Button type="submit" disabled={busy}>
              建立儲存庫
            </Button>
          </form>
          {allRepos.length > 0 ? (
            <RepoLinks repos={allRepos} />
          ) : (
            <p className="text-sm text-muted-foreground">尚無儲存庫。組織儲存庫請於組織頁建立。</p>
          )}
        </section>
      )}

      {section === 'enterprise' && (
        <section className="grid gap-4">
          {enterprises.length > 0 ? (
            <ItemGroup className="gap-1.5">
              {enterprises.map((ent) => (
                <Item
                  key={ent}
                  variant="outline"
                  size="sm"
                  render={<Link to="/enterprises/$enterprise" params={{ enterprise: ent }} />}
                >
                  <IconTile name="globe" tone="blue" />
                  <ItemContent>
                    <ItemTitle>/enterprises/{ent}</ItemTitle>
                    <ItemDescription>企業總覽</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <p className="text-sm text-muted-foreground">尚未加入任何企業。</p>
          )}

          <details className="rounded-xl border border-border bg-card p-4 text-sm">
            <summary className="cursor-pointer font-medium">建立企業或申請組織歸屬</summary>
            <div className="mt-3 grid gap-3">
              <form
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void mutate({
                    op: 'enterprise',
                    action: 'create',
                    enterprise: formValue(form, 'slug').toLowerCase(),
                    name: formValue(form, 'name'),
                  })
                  form.reset()
                }}
              >
                <Input name="slug" required placeholder="新企業代號" />
                <Input name="name" required placeholder="企業名稱" />
                <Button type="submit" size="sm" disabled={busy}>
                  建立企業
                </Button>
              </form>
              <Separator />
              <form
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void mutate({
                    op: 'enterprise',
                    action: 'request',
                    enterprise: formValue(form, 'enterprise').toLowerCase(),
                    org: formValue(form, 'org'),
                  })
                  form.reset()
                }}
              >
                <Input name="enterprise" required placeholder="要加入的企業代號" />
                <Input name="org" required placeholder="組織代號" />
                <Button type="submit" size="sm" variant="outline" disabled={busy}>
                  申請歸屬
                </Button>
              </form>
            </div>
          </details>
        </section>
      )}
    </div>
  )
}
