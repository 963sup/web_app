import type { RepoLinkItem } from '../../modules/collaboration/application/collaboration-workspace.dtos'
import { Checkbox } from '@/interfaces/shadcn/checkbox'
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
import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  CollaborationPersonalRepoForm,
  CollaborationRepoLinks,
} from '../../modules/collaboration/presentation/collaboration-repository-overview.components'

import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import type {
  MyWorkDiscussionItemDto,
  MyWorkFeedDto,
  MyWorkIssueItemDto,
} from '../../modules/my-work/application/my-work-feed.dtos'
import { MyWorkFeed } from '../../modules/my-work/presentation/my-work-feed.components'
import { myWorkFeedQueryOptions } from '../../modules/my-work/presentation/my-work-feed.query-options'
import type { MyWorkFiltersState } from '../../modules/my-work/presentation/my-work-feed.query-options'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

import type { HomeSummary } from './-workspace'
import { Pin, QuickAccess } from './-shortcuts'
import { Tools } from './-shell'

type DomainKey = 'issues' | 'discussions' | 'projects' | 'repository'

const domainLabels: Record<DomainKey, string> = {
  issues: '議題',
  discussions: '討論',
  projects: '專案',
  repository: '儲存庫',
}

const validDomains = new Set<DomainKey>(['issues', 'discussions', 'projects', 'repository'])

type HomeSearch = {
  section?: DomainKey
  repository?: string
  search?: string
  sort?: 'updated' | 'created'
  state?: 'open' | 'closed' | 'all'
  scope?: 'all' | 'created' | 'assigned'
  label?: string
  author?: string
  assignee?: string
  category?: 'all' | 'general' | 'qna' | 'ideas' | 'announcements'
  answered?: 'all' | 'answered' | 'unanswered'
  locked?: 'all' | 'locked' | 'unlocked'
}

const defaultWorkFilters: MyWorkFiltersState = {
  repository: '',
  search: '',
  sort: 'updated',
  state: 'open',
  scope: 'all',
  label: '',
  author: '',
  assignee: '',
  category: 'all',
  answered: 'all',
  locked: 'all',
}

function buildWorkPayload(
  kind: 'issues' | 'discussions',
  filters: MyWorkFiltersState,
  cursor?: string,
) {
  return {
    op: 'myWork',
    kind,
    ...(filters.repository ? { repository: filters.repository } : {}),
    ...(filters.search ? { search: filters.search } : {}),
    ...(filters.sort !== 'updated' ? { sort: filters.sort } : {}),
    ...(filters.author ? { author: filters.author } : {}),
    ...(kind === 'issues'
      ? {
          state: filters.state,
          scope: filters.scope,
          ...(filters.label ? { label: filters.label } : {}),
          ...(filters.assignee ? { assignee: filters.assignee } : {}),
        }
      : {
          category: filters.category,
          answered: filters.answered,
          locked: filters.locked,
          scope: filters.scope === 'created' ? 'created' : 'all',
        }),
    ...(cursor ? { cursor } : {}),
  }
}

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const value = typeof search.section === 'string' ? search.section : undefined
    const section = value && validDomains.has(value as DomainKey) ? (value as DomainKey) : undefined
    const str = (key: string) =>
      typeof search[key] === 'string' && search[key].trim() ? search[key].trim() : undefined
    const sort = search.sort === 'created' || search.sort === 'updated' ? search.sort : undefined
    const state =
      search.state === 'open' || search.state === 'closed' || search.state === 'all'
        ? search.state
        : undefined
    const scope =
      search.scope === 'all' || search.scope === 'created' || search.scope === 'assigned'
        ? search.scope
        : undefined
    const category =
      search.category === 'all' ||
      search.category === 'general' ||
      search.category === 'qna' ||
      search.category === 'ideas' ||
      search.category === 'announcements'
        ? search.category
        : undefined
    const answered =
      search.answered === 'all' ||
      search.answered === 'answered' ||
      search.answered === 'unanswered'
        ? search.answered
        : undefined
    const locked =
      search.locked === 'all' || search.locked === 'locked' || search.locked === 'unlocked'
        ? search.locked
        : undefined
    return {
      ...(section ? { section } : {}),
      ...(str('repository') ? { repository: str('repository') } : {}),
      ...(str('search') ? { search: str('search') } : {}),
      ...(sort ? { sort } : {}),
      ...(state ? { state } : {}),
      ...(scope ? { scope } : {}),
      ...(str('label') ? { label: str('label') } : {}),
      ...(str('author') ? { author: str('author') } : {}),
      ...(str('assignee') ? { assignee: str('assignee') } : {}),
      ...(category ? { category } : {}),
      ...(answered ? { answered } : {}),
      ...(locked ? { locked } : {}),
    }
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
  const searchParams = Route.useSearch()
  const navigate = useNavigate({ from: '/' })
  const { section = null } = searchParams
  const { userId } = account
  const isWorkFeed = section === 'issues' || section === 'discussions'
  const filters: MyWorkFiltersState = {
    repository: searchParams.repository ?? '',
    search: searchParams.search ?? '',
    sort: searchParams.sort ?? 'updated',
    state: searchParams.state ?? 'open',
    scope:
      section === 'discussions' && searchParams.scope === 'assigned'
        ? 'all'
        : (searchParams.scope ?? 'all'),
    label: searchParams.label ?? '',
    author: searchParams.author ?? '',
    assignee: searchParams.assignee ?? '',
    category: searchParams.category ?? 'all',
    answered: searchParams.answered ?? 'all',
    locked: searchParams.locked ?? 'all',
  }
  const filterKey = JSON.stringify([section, filters])
  const [pagedState, setPagedState] = useState<{
    key: string
    items: Array<MyWorkIssueItemDto | MyWorkDiscussionItemDto>
    nextCursor: string | null | undefined
  }>({ key: '', items: [], nextCursor: undefined })
  const [loadingMore, setLoadingMore] = useState(false)

  const { data, loading, reload } = useWorkspace<HomeSummary<RepoLinkItem>>('home:' + userId, () =>
    callWorkspace<HomeSummary<RepoLinkItem>>({ op: 'home' }),
  )
  const isBrowser = typeof window !== 'undefined'
  const workFeed = useQuery(
    myWorkFeedQueryOptions(
      userId,
      section === 'discussions' ? 'discussions' : 'issues',
      filters,
      () =>
        callWorkspace<MyWorkFeedDto>(
          buildWorkPayload(section === 'discussions' ? 'discussions' : 'issues', filters),
        ),
      isWorkFeed && isBrowser,
    ),
  )

  const organizations = Array.isArray(data?.organizations) ? data.organizations : []
  const personalRepos = Array.isArray(data?.personalRepos) ? data.personalRepos : []
  const sharedRepos = Array.isArray(data?.sharedRepos) ? data.sharedRepos : []
  const personalProjects = Array.isArray(data?.personalProjects) ? data.personalProjects : []
  const enterprises = Array.isArray(data?.enterprises) ? data.enterprises : []
  const allRepos = [...personalRepos, ...sharedRepos]
  const handle = data?.handle ?? account.handle ?? null
  const selfSlug = handle ?? userId

  const [editingWork, editWork] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const activeExtraItems = pagedState.key === filterKey ? pagedState.items : []
  const effectiveNextCursor =
    pagedState.key === filterKey && pagedState.nextCursor !== undefined
      ? pagedState.nextCursor
      : (workFeed.data?.nextCursor ?? null)

  function updateWorkFilters(patch: Partial<MyWorkFiltersState>) {
    const next = { ...filters, ...patch }
    void navigate({
      search: {
        section: section ?? 'issues',
        ...(next.repository ? { repository: next.repository } : {}),
        ...(next.search ? { search: next.search } : {}),
        ...(next.sort !== 'updated' ? { sort: next.sort } : {}),
        ...(next.author ? { author: next.author } : {}),
        ...(section === 'issues'
          ? {
              ...(next.state !== 'open' ? { state: next.state } : {}),
              ...(next.scope !== 'all' ? { scope: next.scope } : {}),
              ...(next.label ? { label: next.label } : {}),
              ...(next.assignee ? { assignee: next.assignee } : {}),
            }
          : {
              ...(next.category !== 'all' ? { category: next.category } : {}),
              ...(next.answered !== 'all' ? { answered: next.answered } : {}),
              ...(next.locked !== 'all' ? { locked: next.locked } : {}),
              ...(next.scope === 'created' ? { scope: 'created' } : {}),
            }),
      },
      replace: true,
    })
  }

  async function loadMoreWork() {
    if (!isWorkFeed || !effectiveNextCursor) return
    setLoadingMore(true)
    setNote('')
    try {
      const nextPage = await callWorkspace<MyWorkFeedDto>(
        buildWorkPayload(section, filters, effectiveNextCursor),
      )
      setPagedState((prev) => ({
        key: filterKey,
        items: [...(prev.key === filterKey ? prev.items : []), ...nextPage.items],
        nextCursor: nextPage.nextCursor,
      }))
    } catch {
      setNote('無法載入更多項目，請稍後重試。')
    } finally {
      setLoadingMore(false)
    }
  }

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
  const defaults: ReadonlyArray<{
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

  const workKey = 'workspace:my-work:' + userId
  const [work, setWork] = useState<{ order: Array<string>; hidden: Array<string> }>(() => {
    try {
      const raw = localStorage.getItem(workKey)
      if (raw === null) return { order: [], hidden: [] }
      const { order, hidden } = JSON.parse(raw)
      if (
        [order, hidden].every(
          (keys) => Array.isArray(keys) && keys.every((k) => typeof k === 'string'),
        )
      )
        return { order, hidden }
    } catch {
      // Keep the current session usable when storage is unavailable.
    }
    return { order: [], hidden: [] }
  })
  const { hidden } = work
  const byKey = new Map<string, (typeof defaults)[number]>(defaults.map((item) => [item.key, item]))
  const workItems = [...new Set([...work.order, ...byKey.keys()])].flatMap(
    (key) => byKey.get(key) ?? [],
  )
  function saveWork(next: typeof work) {
    setWork(next)
    try {
      localStorage.setItem(workKey, JSON.stringify(next))
    } catch {
      setNote('瀏覽器無法儲存我的工作設定。')
    }
  }
  function move(index: number, step: number) {
    const order = workItems.map((item) => item.key)
    const [key] = order.splice(index, 1)
    order.splice(index + step, 0, key)
    saveWork({ order, hidden })
  }
  const hasQuickLinks = organizations.length > 0 || allRepos.length > 0

  return (
    <div className="grid min-w-0 gap-5">
      <header className="sticky top-0 z-30 flex bg-background/95 backdrop-blur min-h-11 items-center justify-between gap-2">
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
          {section ? <Pin /> : <Tools topic="我的工作" />}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="重新整理"
            disabled={isWorkFeed ? workFeed.isFetching : loading}
            className="size-11 text-muted-foreground hover:text-foreground"
            onClick={() => {
              if (isWorkFeed) {
                setPagedState({ key: '', items: [], nextCursor: undefined })
                void workFeed.refetch()
              } else {
                reload()
              }
            }}
          >
            <Icon
              name="refresh-cw"
              className={
                (isWorkFeed ? workFeed.isFetching : loading) ? 'size-4.5 animate-spin' : 'size-4.5'
              }
            />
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
                    <ItemDescription>僅限私人存取</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
                <Separator />
                <Item
                  size="sm"
                  className="min-h-13 rounded-none"
                  render={
                    <Link
                      to="/organizations"
                      search={{ create: true }}
                      onClick={() => setCreateOpen(false)}
                    />
                  }
                >
                  <IconTile name="building" tone="amber" />
                  <ItemContent>
                    <ItemTitle>建立組織</ItemTitle>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
                <Separator />
                <Item
                  size="sm"
                  className="min-h-13 rounded-none"
                  render={
                    <Link
                      to="/enterprises"
                      search={{ create: true }}
                      onClick={() => setCreateOpen(false)}
                    />
                  }
                >
                  <IconTile name="globe" tone="blue" />
                  <ItemContent>
                    <ItemTitle>建立企業</ItemTitle>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground" />
                </Item>
              </div>
            </SheetContent>
          </Sheet>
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
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">我的工作</h2>
              <Button
                variant="ghost"
                aria-expanded={editingWork}
                onClick={() => editWork(!editingWork)}
              >
                {editingWork ? '完成' : '編輯我的工作'}
              </Button>
            </div>
            <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
              {editingWork ? (
                workItems.map(({ key, label }, index) => (
                  <div key={key} className="flex min-h-12 items-center px-3 text-sm">
                    <label className="flex min-h-12 flex-1 items-center gap-3">
                      <Checkbox
                        aria-label={label}
                        checked={!hidden.includes(key)}
                        onCheckedChange={(checked) =>
                          saveWork({
                            order: workItems.map((item) => item.key),
                            hidden: checked ? hidden.filter((k) => k !== key) : [...hidden, key],
                          })
                        }
                      />
                      {label}
                    </label>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={'上移 ' + label}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      ↑
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={'下移 ' + label}
                      disabled={index === workItems.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </Button>
                  </div>
                ))
              ) : workItems.every((item) => hidden.includes(item.key)) ? (
                <p className="p-3 text-sm">已隱藏所有項目，可編輯以恢復。</p>
              ) : (
                workItems
                  .filter((item) => !hidden.includes(item.key))
                  .map((item, idx) => (
                    <div key={item.key}>
                      {idx > 0 && <Separator inset />}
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
                        className="h-12 w-full justify-between rounded-none px-4 font-normal hover:bg-muted/50"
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
                  ))
              )}
            </div>
            {data && data.unreadNotifications > 0 && (
              <Link
                to="/notifications"
                className="mt-2 flex min-h-11 items-center gap-2 rounded-lg bg-primary/10 px-3 text-sm font-medium"
              >
                <Icon name="bell" className="size-4" />
                {data.unreadNotifications} 則未讀通知
              </Link>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-medium">
              <Link
                className="flex min-h-12 items-center gap-2 rounded-xl border px-3 hover:bg-muted"
                to="/"
                search={{ section: 'issues', scope: 'assigned', state: 'open' }}
              >
                <Icon name="circle-dot" className="size-4 text-emerald-600" />
                指派給我
              </Link>
              <Link
                className="flex min-h-12 items-center gap-2 rounded-xl border px-3 hover:bg-muted"
                to="/notifications"
                search={{ filter: 'saved' }}
              >
                <Icon name="clock" className="size-4 text-amber-600" />
                稍後處理
              </Link>
            </div>
          </section>

          <QuickAccess />
          <QuickAccess list="shortcuts" />
          {hasQuickLinks && (
            <section aria-label="快速進入" className="grid gap-1">
              <h2 className="text-sm font-semibold text-foreground">快速進入</h2>
              <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
                <ItemGroup className="gap-0">
                  {organizations.map((o, idx) => (
                    <div key={o.org}>
                      {idx > 0 && <Separator inset />}
                      <Item
                        size="sm"
                        className="min-h-14 rounded-none px-4"
                        render={<Link to="/$owner" params={{ owner: o.org }} />}
                      >
                        <IconTile name="building" tone="amber" />
                        <ItemContent>
                          <ItemTitle>{o.org}</ItemTitle>
                          <ItemDescription>
                            {o.role === 'owner' ? '擁有者' : '成員'}
                          </ItemDescription>
                        </ItemContent>
                        <Icon name="chevron-right" className="text-muted-foreground/70" />
                      </Item>
                    </div>
                  ))}
                  {organizations.length > 0 && allRepos.length > 0 && <Separator inset />}
                  {allRepos.length > 0 && <CollaborationRepoLinks repos={allRepos} />}
                </ItemGroup>
              </div>
            </section>
          )}
        </div>
      )}

      {(section === 'issues' || section === 'discussions') && (
        <MyWorkFeed
          kind={section}
          data={workFeed.data}
          extraItems={activeExtraItems}
          loading={workFeed.isPending}
          error={workFeed.isError}
          loadingMore={loadingMore}
          nextCursor={effectiveNextCursor}
          filters={filters}
          repositories={workFeed.data?.facets.repositories ?? []}
          onChangeFilters={updateWorkFilters}
          onResetFilters={() => updateWorkFilters(defaultWorkFilters)}
          onLoadMore={() => void loadMoreWork()}
        />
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
                    {idx > 0 && <Separator inset />}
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
