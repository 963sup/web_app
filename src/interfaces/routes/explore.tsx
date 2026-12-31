import { ExploreSearchHeader } from '../../modules/my-work/presentation/my-work-explore-search.components'
import { Pin, QuickAccess } from '../../modules/identity/presentation/identity-shortcuts.components'
import {
  RecommendedRepos,
  RepositoryResults,
  StarActivity,
  WeeklyTrending,
} from '../../modules/collaboration/presentation/collaboration-discovery.components'
import { Group, row } from '@/interfaces/shadcn/result-group'
import { DiscussionActivity } from '../../modules/discussions/presentation/discussions-activity.components'
import { ProjectResults } from '../../modules/project/presentation/project-search.components'
import {
  OrganizationResults,
  People,
} from '../../modules/organization/presentation/organization-search.components'
import { EnterpriseResults } from '../../modules/enterprise/presentation/enterprise-search.components'
import { WorkResults } from '../../modules/my-work/presentation/my-work-search.components'
import { Button } from '@/interfaces/shadcn/button'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'
import { formatUserLabel } from '../shadcn/format'

export const Route = createFileRoute('/explore')({
  validateSearch: (s: Record<string, unknown>): { q?: string } =>
    typeof s.q === 'string' && s.q.trim() ? { q: s.q.trim().slice(0, 80) } : {},
  component: Explore,
})
function Explore() {
  return (
    <Login
      loginProof={loginProof}
      send={sendIdentity}
      panel={(account) => <Directory key={account.userId} account={account} />}
    />
  )
}
function ActivityFeed({ user }: { user: string }) {
  const feed = useQuery({
    queryKey: ['workspace', 'activityFeed', user],
    queryFn: () => callWorkspace({ op: 'activityFeed' }),
    staleTime: 0,
    gcTime: 0,
    enabled: typeof window !== 'undefined',
  })
  return (
    <Group title="追蹤動態">
      {feed.isPending ? (
        <p className={row} role="status">
          載入動態中…
        </p>
      ) : feed.isError ? (
        <p className={row} role="alert">
          無法載入動態<Button onClick={() => void feed.refetch()}>重試</Button>
        </p>
      ) : feed.data.items.length === 0 ? (
        <p className={row}>尚無可見的追蹤動態</p>
      ) : (
        feed.data.items.map((item) =>
          item.kind === 'discussion' ? (
            <DiscussionActivity
              item={item}
              key={item.owner + '/' + item.name + '#' + item.number}
            />
          ) : (
            <StarActivity item={item} key={item.user + '/' + item.owner + '/' + item.name} />
          ),
        )
      )}
    </Group>
  )
}
function Directory({ account }: { account: LoginAccount }) {
  const { q = '' } = Route.useSearch()
  const home = useWorkspace('home:' + account.userId, () => callWorkspace({ op: 'home' }))
  const { data } = home
  const matches = (name: string) => name.toLowerCase().includes(q.toLowerCase())
  const repos = [...(data?.personalRepos ?? []), ...(data?.sharedRepos ?? [])].filter((x) =>
    matches(formatUserLabel(x.owner) + '/' + x.name),
  )
  const projects = data?.personalProjects.filter((x) => matches(x.title)) ?? []
  const orgs = data?.organizations.filter((x) => matches(x.org)) ?? []
  const enterprises = data?.enterprises.filter(matches) ?? []
  return (
    <main className="mx-auto grid max-w-5xl min-w-0 gap-6 px-4 py-5 sm:p-6">
      <ExploreSearchHeader
        key={q}
        q={q}
        pinAction={<Pin />}
        recentPanel={<QuickAccess list="recent" />}
      />
      {!q && (
        <>
          <ActivityFeed user={account.userId} />
          <WeeklyTrending user={account.userId} load={callWorkspace} />
          <RecommendedRepos user={account.userId} load={callWorkspace} />
        </>
      )}
      <div className="grid min-w-0 gap-5 md:grid-cols-2">
        {(['issues', 'discussions'] as const).map((kind) => (
          <WorkResults load={callWorkspace} key={kind} user={account.userId} kind={kind} q={q} />
        ))}
        {q && <People load={callWorkspace} user={account.userId} q={q} />}
        {home.loading ? (
          <p role="status">載入資源中…</p>
        ) : home.error ? (
          <p role="alert">
            {home.error}
            <Button onClick={home.reload}>重試</Button>
          </p>
        ) : (
          <>
            <RepositoryResults repos={repos} />
            <ProjectResults projects={projects} owner={account.handle ?? account.userId} />
            {orgs.length + enterprises.length > 0 && (
              <Group title="組織與企業">
                <OrganizationResults orgs={orgs} />
                <EnterpriseResults enterprises={enterprises} />
              </Group>
            )}
            {!repos.length && !projects.length && !orgs.length && !enterprises.length && (
              <p className="text-sm text-muted-foreground">沒有符合的儲存庫、專案、組織或企業。</p>
            )}
          </>
        )}
      </div>
    </main>
  )
}
