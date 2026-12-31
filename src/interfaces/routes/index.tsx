import { QuickCreate } from '../../modules/my-work/presentation/my-work-quick-create.components'
import { parseWorkFilters } from '../../modules/my-work/presentation/my-work-feed.schemas'
import { useMyWorkPage } from '../../modules/my-work/presentation/my-work-page.components'
import { WorkNavigation } from '../../modules/my-work/presentation/my-work-navigation.components'
import { OrganizationLinks } from '../../modules/organization/presentation/organization-links.components'
import { PersonalProjects } from '../../modules/project/presentation/project-home.components'
import { PersonalRepositories } from '../../modules/collaboration/presentation/collaboration-home.components'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { ItemGroup } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { CollaborationRepoLinks } from '../../modules/collaboration/presentation/collaboration-repository-list.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import type { MyWorkFiltersState } from '../../modules/my-work/presentation/my-work-feed.query-options'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { useWorkspace } from './-workspace'
import { Pin, QuickAccess } from '../../modules/identity/presentation/identity-shortcuts.components'
import { Tools } from './-shell'

type DomainKey = 'issues' | 'discussions' | 'projects' | 'repository'

const domainLabels: Record<DomainKey, string> = {
  issues: '議題',
  discussions: '討論',
  projects: '專案',
  repository: '儲存庫',
}

const validDomains = new Set<DomainKey>(['issues', 'discussions', 'projects', 'repository'])

type HomeSearch = Partial<MyWorkFiltersState> & { section?: DomainKey }
export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const value = typeof search.section === 'string' ? search.section : undefined
    const section = value && validDomains.has(value as DomainKey) ? (value as DomainKey) : undefined
    return { ...(section ? { section } : {}), ...parseWorkFilters(search) }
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
  const { section = null, ...criteria } = searchParams
  const userId = account.userId
  const isWorkFeed = section === 'issues' || section === 'discussions'
  const feed = useMyWorkPage(
    userId,
    isWorkFeed ? section : null,
    criteria,
    callWorkspace,
    (search) => void navigate({ search, replace: true }),
  )
  const { data, loading, reload } = useWorkspace('home:' + userId, () =>
    callWorkspace({ op: 'home' }),
  )
  const organizations = Array.isArray(data?.organizations) ? data.organizations : []
  const personalRepos = Array.isArray(data?.personalRepos) ? data.personalRepos : []
  const sharedRepos = Array.isArray(data?.sharedRepos) ? data.sharedRepos : []
  const personalProjects = Array.isArray(data?.personalProjects) ? data.personalProjects : []
  const enterprises = Array.isArray(data?.enterprises) ? data.enterprises : []
  const allRepos = [...personalRepos, ...sharedRepos]
  const handle = data?.handle ?? account.handle ?? null
  const selfSlug = handle ?? userId
  const ready = !loading && data !== null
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
            disabled={isWorkFeed ? feed.loading : loading}
            className="size-11 text-muted-foreground hover:text-foreground"
            onClick={isWorkFeed ? feed.refresh : reload}
          >
            <Icon
              name="refresh-cw"
              className={
                (isWorkFeed ? feed.loading : loading) ? 'size-4.5 animate-spin' : 'size-4.5'
              }
            />
          </Button>

          <QuickCreate />
        </div>
      </header>

      {section === null && (
        <div
          className={
            hasQuickLinks
              ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start'
              : 'grid gap-6'
          }
        >
          <WorkNavigation
            userId={userId}
            counts={
              ready
                ? {
                    projects: personalProjects.length,
                    repository: allRepos.length,
                    organization: organizations.length,
                    enterprise: enterprises.length,
                  }
                : {}
            }
          >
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
          </WorkNavigation>
          <QuickAccess />
          <QuickAccess list="shortcuts" />
          {hasQuickLinks && (
            <section aria-label="快速進入" className="grid gap-1">
              <h2 className="text-sm font-semibold text-foreground">快速進入</h2>
              <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
                <ItemGroup className="gap-0">
                  <OrganizationLinks organizations={organizations} />
                  {organizations.length > 0 && allRepos.length > 0 && <Separator inset />}
                  {allRepos.length > 0 && <CollaborationRepoLinks repos={allRepos} />}
                </ItemGroup>
              </div>
            </section>
          )}
        </div>
      )}

      {feed.content}
      {section === 'projects' && (
        <PersonalProjects personalProjects={personalProjects} selfSlug={selfSlug} />
      )}
      {section === 'repository' && (
        <PersonalRepositories
          userId={userId}
          allRepos={allRepos}
          reload={reload}
          create={(operation) => postIdentity({ action: 'manage', operation })}
        />
      )}
    </div>
  )
}
