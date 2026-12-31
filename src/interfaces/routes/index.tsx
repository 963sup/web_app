import { parseWorkFilters } from '../../modules/my-work/presentation/my-work-feed.schemas'
import { useMyWorkPage } from '../../modules/my-work/presentation/my-work-page.components'
import {
  WorkHeader,
  WorkNavigation,
} from '../../modules/my-work/presentation/my-work-navigation.components'
import { OrganizationLinks } from '../../modules/organization/presentation/organization-links.components'
import { PersonalProjects } from '../../modules/project/presentation/project-home.components'
import { PersonalRepositories } from '../../modules/collaboration/presentation/collaboration-home.components'
import { ItemGroup } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { CollaborationRepoLinks } from '../../modules/collaboration/presentation/collaboration-repository-list.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import type { MyWorkFiltersState } from '../../modules/my-work/presentation/my-work-feed.query-options'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { useWorkspace } from './-workspace'
import { Pin, QuickAccess } from '../../modules/identity/presentation/identity-shortcuts.components'
import { Tools } from './-shell'

import type { DomainKey } from '../../modules/my-work/presentation/my-work-navigation.components'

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
  const organizations = data?.organizations ?? []
  const personalRepos = data?.personalRepos ?? []
  const sharedRepos = data?.sharedRepos ?? []
  const personalProjects = data?.personalProjects ?? []
  const enterprises = data?.enterprises ?? []
  const allRepos = [...personalRepos, ...sharedRepos]
  const handle = data?.handle ?? account.handle ?? null
  const selfSlug = handle ?? userId
  const ready = !loading && data !== null
  const hasQuickLinks = organizations.length > 0 || allRepos.length > 0

  return (
    <div className="grid min-w-0 gap-5">
      <WorkHeader
        section={section}
        loading={isWorkFeed ? feed.loading : loading}
        reload={isWorkFeed ? feed.refresh : reload}
      >
        {section ? <Pin /> : <Tools topic="我的工作" />}
      </WorkHeader>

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
            unread={data?.unreadNotifications ?? 0}
          />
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
