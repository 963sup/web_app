import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/interfaces/shadcn/sheet'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import {
  CollaborationPersonalRepoForm,
  CollaborationRepoLinks,
} from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import type { RepoLinkItem } from '../../modules/collaboration/presentation/collaboration-repository-overview.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

type OrgEntry = { org: string; role: string }

type HomeSummary = {
  userId: string
  handle: string | null
  organizations: Array<OrgEntry>
  personalRepos: Array<RepoLinkItem>
  sharedRepos: Array<RepoLinkItem>
  personalProjects: Array<{ number: number; title: string; closed: boolean }>
  enterprises: Array<string>
}

type DomainKey = 'issues' | 'discussions' | 'projects' | 'repository'

const domainLabels: Record<DomainKey, string> = {
  issues: '議題',
  discussions: '討論',
  projects: '專案',
  repository: '儲存庫',
}

const validDomains = new Set<DomainKey>(['issues', 'discussions', 'projects', 'repository'])

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): { section?: DomainKey } => {
    const value = typeof search.section === 'string' ? search.section : undefined
    return value && validDomains.has(value as DomainKey) ? { section: value as DomainKey } : {}
  },
  component: Home,
})

function Home() {
  return (
    <main className="mx-auto grid w-full max-w-5xl min-w-0 gap-6 px-4 py-5 text-foreground sm:px-6 sm:py-6">
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => <WorkspaceHub key={account.userId} account={account} />}
      />
    </main>
  )
}

function WorkspaceHub({ account }: { account: LoginAccount }) {
  const { section = null } = Route.useSearch()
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

  const [createOpen, setCreateOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function mutate(operation: Record<string, string>) {
    setBusy(true)
    setNote('')
    try {
      await postIdentity({ action: 'manage', operation })
      reload()
    } catch {
      setNote('無法完成操作，請確認代號格式與權限。')
    } finally {
      setBusy(false)
    }
  }

  const ready = !loading && data !== null
  const workItems: ReadonlyArray<{
    key: DomainKey | 'organization' | 'enterprise'
    label: string
    icon: IconName
    tone: IconTone
    count?: number
    to?: '/organizations' | '/enterprises'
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
      to: '/enterprises',
    },
  ]

  const hasQuickLinks = organizations.length > 0 || allRepos.length > 0

  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex min-h-11 items-center justify-between gap-2">
        {section ? (
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              nativeButton={false}
              role="link"
              aria-label="返回工作區"
              className="size-11"
              render={<Link to="/" />}
              onClick={() => setNote('')}
            >
              <Icon name="arrow-left" className="size-5" />
            </Button>
            <h1 className="text-xl font-semibold tracking-tight">{domainLabels[section]}</h1>
          </div>
        ) : (
          <h1 className="text-2xl font-bold tracking-tight">首頁</h1>
        )}

        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="重新整理"
            disabled={loading}
            className="size-11 text-muted-foreground hover:text-foreground"
            onClick={() => reload()}
          >
            <Icon name="refresh-cw" className={loading ? 'size-4.5 animate-spin' : 'size-4.5'} />
          </Button>

          <Sheet open={createOpen} onOpenChange={setCreateOpen}>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="快速建立"
                  className="size-11 text-muted-foreground hover:text-foreground"
                />
              }
            >
              <Icon name="plus" className="size-5" />
            </SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>快速建立</SheetTitle>
                <SheetDescription>前往對應空間新增資源</SheetDescription>
              </SheetHeader>
              <div className="grid px-2 pb-4">
                <Item
                  size="sm"
                  className="min-h-13 rounded-none"
                  render={
                    <Link
                      to="/"
                      search={{ section: 'repository' }}
                      onClick={() => setCreateOpen(false)}
                    />
                  }
                >
                  <IconTile name="book" tone="zinc" />
                  <ItemContent>
                    <ItemTitle>建立個人儲存庫</ItemTitle>
                    <ItemDescription>在個人空間新增私人儲存庫</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
                <Separator />
                <Item
                  size="sm"
                  className="min-h-13 rounded-none"
                  render={<Link to="/organizations" onClick={() => setCreateOpen(false)} />}
                >
                  <IconTile name="building" tone="amber" />
                  <ItemContent>
                    <ItemTitle>管理或建立組織</ItemTitle>
                    <ItemDescription>檢視邀請、成員、團隊與儲存庫</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
                <Separator />
                <Item
                  size="sm"
                  className="min-h-13 rounded-none"
                  render={<Link to="/enterprises" onClick={() => setCreateOpen(false)} />}
                >
                  <IconTile name="globe" tone="blue" />
                  <ItemContent>
                    <ItemTitle>管理或建立企業</ItemTitle>
                    <ItemDescription>跨組織歸屬、內部儲存庫與企業團隊</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
              </div>
            </SheetContent>
          </Sheet>

          <Link
            to="/profile"
            aria-label="個人檔案"
            className="inline-flex size-11 items-center justify-center rounded-full transition-opacity hover:opacity-85"
          >
            <Avatar className="size-8">
              <AvatarFallback className="text-xs font-medium">{avatarText}</AvatarFallback>
            </Avatar>
          </Link>
        </div>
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
              ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start'
              : 'grid gap-6'
          }
        >
          <section aria-label="我的工作" className="grid gap-1">
            <h2 className="text-sm font-semibold text-foreground">我的工作</h2>
            <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              {workItems.map((item, idx) => (
                <div key={item.key}>
                  {idx > 0 && <Separator className="ml-16" />}
                  <Button
                    variant="ghost"
                    nativeButton={false}
                    role="link"
                    render={
                      item.to ? (
                        <Link to={item.to} />
                      ) : (
                        <Link to="/" search={{ section: item.key as DomainKey }} />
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
            </div>
          </section>

          {hasQuickLinks && (
            <section aria-label="快速進入" className="grid gap-1">
              <h2 className="text-sm font-semibold text-foreground">快速進入</h2>
              <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
                <ItemGroup className="gap-0">
                  {organizations.map((o, idx) => (
                    <div key={o.org}>
                      {idx > 0 && <Separator className="ml-16" />}
                      <Item
                        size="sm"
                        className="min-h-14 rounded-none px-4"
                        render={<Link to="/$owner" params={{ owner: o.org }} />}
                      >
                        <IconTile name="building" tone="amber" />
                        <ItemContent>
                          <ItemTitle>/{o.org}</ItemTitle>
                          <ItemDescription>
                            {o.role === 'owner' ? '擁有者' : '成員'}
                          </ItemDescription>
                        </ItemContent>
                        <Icon name="chevron-right" className="text-muted-foreground/70" />
                      </Item>
                    </div>
                  ))}
                  {organizations.length > 0 && allRepos.length > 0 && (
                    <Separator className="ml-16" />
                  )}
                  {allRepos.length > 0 && <CollaborationRepoLinks repos={allRepos} />}
                </ItemGroup>
              </div>
            </section>
          )}
        </div>
      )}

      {(section === 'issues' || section === 'discussions') && (
        <section className="grid gap-3">
          {allRepos.length > 0 ? (
            <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              <CollaborationRepoLinks repos={allRepos} target={section} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              尚無儲存庫，請先於「儲存庫」建立後檢視{domainLabels[section]}。
            </p>
          )}
        </section>
      )}

      {section === 'projects' && (
        <section className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">個人與組織專案於各所屬空間管理</p>
            <Link
              to="/$owner"
              params={{ owner: selfSlug }}
              search={{ section: 'projects' }}
              className="shrink-0 text-xs font-medium whitespace-nowrap text-primary hover:underline"
            >
              管理個人專案 →
            </Link>
          </div>
          {personalProjects.length > 0 ? (
            <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              <ItemGroup className="gap-0">
                {personalProjects.map((p, idx) => (
                  <div key={p.number}>
                    {idx > 0 && <Separator className="ml-16" />}
                    <Item
                      size="sm"
                      className="min-h-14 rounded-none px-4"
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
                      <Icon name="chevron-right" className="text-muted-foreground/70" />
                    </Item>
                  </div>
                ))}
              </ItemGroup>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">尚無個人專案。</p>
          )}
        </section>
      )}

      {section === 'repository' && (
        <section className="grid gap-4">
          <CollaborationPersonalRepoForm
            busy={busy}
            onCreate={(repo) =>
              void mutate({
                op: 'repository',
                kind: 'personal',
                ownerId: account.userId,
                name: repo,
                action: 'create',
              })
            }
          />
          {allRepos.length > 0 ? (
            <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              <CollaborationRepoLinks repos={allRepos} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">尚無儲存庫。組織儲存庫請於組織頁建立。</p>
          )}
        </section>
      )}
    </div>
  )
}
