import {
  ActivityFeed,
  ExploreSearchHeader,
  WorkResults,
  exploreMatches,
} from '../../modules/my-work/ui'
import { Login, Pin, QuickAccess } from '../../modules/identity/ui'
import {
  RecommendedRepos,
  RepositoryResults,
  StarActivity,
  WeeklyTrending,
} from '../../modules/collaboration/ui'
import { DiscussionActivity } from '../../modules/discussions/ui'
import { ProjectResults } from '../../modules/project/ui'
import { OrganizationResults, People } from '../../modules/organization/ui'
import { EnterpriseResults } from '../../modules/enterprise/ui'
import type { LoginAccount } from '../../modules/identity/ui'
import { Group } from '@/interfaces/shadcn/result-group'
import { Button } from '@/interfaces/shadcn/button'
import { createFileRoute } from '@tanstack/react-router'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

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
function Directory({ account }: { account: LoginAccount }) {
  const { q = '' } = Route.useSearch()
  const home = useWorkspace('home:' + account.userId, () => callWorkspace({ op: 'home' }))
  const { repos, projects, orgs, enterprises, empty } = exploreMatches(home.data, q)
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
          <ActivityFeed
            user={account.userId}
            load={() => callWorkspace({ op: 'activityFeed' })}
            render={(item) =>
              item.kind === 'discussion' ? (
                <DiscussionActivity
                  item={item}
                  key={item.owner + '/' + item.name + '#' + item.number}
                />
              ) : (
                <StarActivity item={item} key={item.user + '/' + item.owner + '/' + item.name} />
              )
            }
          />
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
            {empty && (
              <p className="text-sm text-muted-foreground">沒有符合的儲存庫、專案、組織或企業。</p>
            )}
          </>
        )}
      </div>
    </main>
  )
}
