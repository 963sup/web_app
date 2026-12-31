import type { RepoLinkItem } from '../../modules/collaboration/application/collaboration-workspace.dtos'
import { useQuery } from '@tanstack/react-query'
import { handle } from '../../shared/primitives/handle'
import { Pin, QuickAccess } from './-shortcuts'
import { Input } from '@/interfaces/shadcn/input'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import type { MyWorkFeedDto } from '../../modules/my-work/application/my-work-feed.dtos'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { formatRelativeAge, formatUserLabel } from '../shadcn/format'
import { Icon } from '../shadcn/icon'
import { Button } from '../shadcn/button'
import { useWorkspace } from './-workspace'
import type { HomeSummary } from './-workspace'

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
const row =
  'flex min-h-12 items-center gap-3 px-4 py-3 text-sm font-medium wrap-anywhere hover:bg-muted'
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 content-start gap-2">
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      <div className="divide-y rounded-xl border bg-card">{children}</div>
    </section>
  )
}
function resourceTarget(term: string) {
  const path = term.startsWith(location.origin + '/') ? term.slice(location.origin.length) : term
  const match = /^\/([a-z0-9-]{1,39})\/([-a-z0-9_.]{1,100})(?:\/issues\/([1-9]\d*))?\/?$/i.exec(
    path,
  )
  if (!match) return null
  const [, slug, repo, number] = match
  if (repo === '.' || repo === '..' || (number && !Number.isSafeInteger(Number(number))))
    return null
  try {
    const owner = handle(slug)
    if (['profile', 'ai', 'organizations'].includes(owner)) return null
    return { owner, repo, number }
  } catch {
    return null
  }
}

function SearchHeader({ q }: { q: string }) {
  const navigate = Route.useNavigate()
  const [invalid, setInvalid] = useState(false)
  const [empty, setEmpty] = useState(!q)
  return (
    <>
      <header className="sticky top-0 z-20 grid gap-3 bg-background/95 pb-3 backdrop-blur">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">探索</h1>
          <div className="flex">
            <Pin />
            <Link
              to="/ai"
              search={{ topic: '搜尋工作資源' }}
              className="grid size-11 place-items-center"
              aria-label="AI 助手"
            >
              <Icon name="message-square" className="size-5" />
            </Link>
          </div>
        </div>
        <form
          role="search"
          className="flex items-center gap-2 rounded-xl border bg-muted pl-3 pr-1"
          onSubmit={(e) => {
            e.preventDefault()
            const value = new FormData(e.currentTarget).get('q')
            const term = typeof value === 'string' ? value.trim() : ''
            if (/^(?:[a-z][a-z0-9+.-]*:\/\/|https?:|javascript:|data:|[/\\])/i.test(term)) {
              const target = resourceTarget(term)
              if (!target) return setInvalid(true)
              const { owner, repo, number } = target
              if (number)
                void navigate({
                  to: '/$owner/$repo/issues/$number',
                  params: { owner, repo, number },
                })
              else void navigate({ to: '/$owner/$repo', params: { owner, repo } })
              return
            }
            void navigate({ search: term ? { q: term.slice(0, 80) } : {} })
          }}
        >
          <Icon name="search" className="size-4 text-muted-foreground" />
          <Input
            key={q}
            type="search"
            name="q"
            aria-label="搜尋工作區"
            placeholder="搜尋或貼上本站儲存庫、議題網址"
            defaultValue={q}
            onChange={(event) => {
              setInvalid(false)
              setEmpty(!event.currentTarget.value.trim())
            }}
            className="h-12 min-w-0 flex-1 bg-transparent"
          />
          <Button type="submit" variant="ghost">
            搜尋
          </Button>
        </form>
        {invalid && <p role="alert">僅支援本站儲存庫或議題網址。</p>}
        {q && (
          <Link className="text-sm text-primary wrap-anywhere" to="/explore">
            清除搜尋「{q}」
          </Link>
        )}
      </header>
      {empty && <QuickAccess list="recent" />}
    </>
  )
}
function RecommendedRepos({ user }: { user: string }) {
  const result = useQuery({
    queryKey: ['workspace', 'recommendedRepos', user],
    queryFn: () =>
      callWorkspace<{ items: Array<{ owner: string; name: string }> }>({ op: 'recommendedRepos' }),
    staleTime: 0,
    gcTime: 0,
    enabled: typeof window !== 'undefined',
  })
  if (result.isError)
    return (
      <p role="alert" className={row}>
        無法載入推薦儲存庫<Button onClick={() => void result.refetch()}>重試</Button>
      </p>
    )
  if (!result.data?.items.length) return null
  return (
    <Group title="為你推薦">
      {result.data.items.map(({ owner, name }) => (
        <Link
          key={owner + '/' + name}
          className={row}
          to="/$owner/$repo"
          params={{ owner, repo: name }}
        >
          {formatUserLabel(owner).replace(/^@/, '')}/{name}
        </Link>
      ))}
    </Group>
  )
}
type WeeklyRepo = { owner: string; name: string; count: number }
function WeeklyTrending({ user }: { user: string }) {
  const trending = useQuery({
    queryKey: ['workspace', 'weeklyTrending', user],
    queryFn: () => callWorkspace<{ items: Array<WeeklyRepo> }>({ op: 'weeklyTrending' }),
    staleTime: 0,
    gcTime: 0,
    enabled: typeof window !== 'undefined',
  })
  return (
    <Group title="本週熱門儲存庫">
      {trending.isPending ? (
        <p role="status" className={row}>
          載入熱門儲存庫中…
        </p>
      ) : trending.isError ? (
        <p role="alert" className={row}>
          無法載入熱門儲存庫<Button onClick={() => void trending.refetch()}>重試</Button>
        </p>
      ) : !trending.data.items.length ? (
        <p className={row}>近 7 天尚無加星紀錄</p>
      ) : (
        trending.data.items.map(({ owner, name, count }, index) => (
          <Link
            key={owner + '/' + name}
            className={row}
            to="/$owner/$repo"
            params={{ owner, repo: name }}
          >
            <span className="text-muted-foreground tabular-nums">{index + 1}</span>
            <span className="min-w-0">
              {formatUserLabel(owner).replace(/^@/, '')}/{name}
            </span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">
              近 7 天 ★ {count}
            </span>
          </Link>
        ))
      )}
    </Group>
  )
}
type Activity = { owner: string; name: string; createdAt: number } & (
  | { kind: 'star'; user: string }
  | { kind: 'discussion'; number: number; title: string }
)
function ActivityFeed({ user }: { user: string }) {
  const feed = useQuery({
    queryKey: ['workspace', 'activityFeed', user],
    queryFn: () => callWorkspace<{ items: Array<Activity> }>({ op: 'activityFeed' }),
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
            <Link
              className={row}
              key={item.owner + '/' + item.name + '#' + item.number}
              to="/$owner/$repo/discussions/$number"
              params={{ owner: item.owner, repo: item.name, number: String(item.number) }}
            >
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">
                  {item.owner}/{item.name} · 新討論 · {formatRelativeAge(item.createdAt)}
                </span>
                {item.title}
              </span>
            </Link>
          ) : (
            <div
              key={item.user + '/' + item.owner + '/' + item.name}
              className="flex flex-wrap items-center gap-x-2 px-4 py-3 text-sm wrap-anywhere"
            >
              <Link className="font-semibold" to="/$owner" params={{ owner: item.user }}>
                {formatUserLabel(item.user)}
              </Link>
              加星了
              <Link
                className="text-primary"
                to="/$owner/$repo"
                params={{ owner: item.owner, repo: item.name }}
              >
                {formatUserLabel(item.owner).replace(/^@/, '')}/{item.name}
              </Link>
              <span className="text-xs text-muted-foreground">
                {formatRelativeAge(item.createdAt)}
              </span>
            </div>
          ),
        )
      )}
    </Group>
  )
}
function Directory({ account }: { account: LoginAccount }) {
  const { q = '' } = Route.useSearch()
  const home = useWorkspace<HomeSummary<RepoLinkItem>>('home:' + account.userId, () =>
    callWorkspace({ op: 'home' }),
  )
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
      <SearchHeader key={q} q={q} />
      {!q && (
        <>
          <ActivityFeed user={account.userId} />
          <WeeklyTrending user={account.userId} />
          <RecommendedRepos user={account.userId} />
        </>
      )}
      <div className="grid min-w-0 gap-5 md:grid-cols-2">
        {(['issues', 'discussions'] as const).map((kind) => (
          <Work key={kind} user={account.userId} kind={kind} q={q} />
        ))}
        {q && <People user={account.userId} q={q} />}
        {home.loading ? (
          <p role="status">載入資源中…</p>
        ) : home.error ? (
          <p role="alert">
            {home.error}
            <Button onClick={home.reload}>重試</Button>
          </p>
        ) : (
          <>
            {repos.length > 0 && (
              <Group title="儲存庫">
                {repos.map((x) => (
                  <Link
                    key={x.owner + '/' + x.name}
                    className={row}
                    to="/$owner/$repo"
                    params={{ owner: x.owner, repo: x.name }}
                  >
                    <Icon name="book" className="size-4 text-sky-500" />
                    {formatUserLabel(x.owner)}/{x.name}
                  </Link>
                ))}
              </Group>
            )}
            {projects.length > 0 && (
              <Group title="個人專案">
                {projects.map((x) => (
                  <Link
                    key={x.number}
                    className={row}
                    to="/users/$owner/projects/$number"
                    params={{ owner: account.handle ?? account.userId, number: String(x.number) }}
                  >
                    <Icon name="folder" className="size-4 text-violet-500" />
                    {x.title}
                  </Link>
                ))}
              </Group>
            )}
            {orgs.length + enterprises.length > 0 && (
              <Group title="組織與企業">
                {orgs.map((x) => (
                  <Link key={'org:' + x.org} className={row} to="/$owner" params={{ owner: x.org }}>
                    <Icon name="users" className="size-4" />
                    {x.org}
                  </Link>
                ))}
                {enterprises.map((x) => (
                  <Link
                    key={'ent:' + x}
                    className={row}
                    to="/enterprises/$enterprise"
                    params={{ enterprise: x }}
                  >
                    <Icon name="building" className="size-4" />
                    {x}
                  </Link>
                ))}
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
function Work({ kind, user, q }: { kind: 'issues' | 'discussions'; user: string; q: string }) {
  const issues = kind === 'issues'
  const feed = useWorkspace<MyWorkFeedDto>(
    'explore:' + user + ':' + kind + ':' + encodeURIComponent(q),
    () => callWorkspace({ op: 'myWork', kind, search: q, state: 'all', scope: 'all', limit: 5 }),
    Boolean(q),
  )
  return (
    <Group title={issues ? '議題' : '討論'}>
      {feed.loading ? (
        <p role="status" className={row}>
          搜尋中…
        </p>
      ) : feed.error ? (
        <p role="alert">
          {feed.error}
          <Button onClick={feed.reload}>重試</Button>
        </p>
      ) : (
        feed.data?.items.map((x) => (
          <Link
            key={x.id}
            className={row}
            to={issues ? '/$owner/$repo/issues/$number' : '/$owner/$repo/discussions/$number'}
            params={{ owner: x.owner, repo: x.repo, number: String(x.number) }}
          >
            <div>
              <p className="text-xs text-muted-foreground">
                {formatUserLabel(x.owner)}/{x.repo} #{x.number}
              </p>
              {x.title}
            </div>
          </Link>
        ))
      )}
      {!feed.error && feed.data?.items.length === 0 && <p className={row}>沒有符合的結果</p>}
      <Link
        className={row + ' text-primary'}
        to="/"
        search={{ section: kind, search: q || undefined, state: 'all', scope: 'all' }}
      >
        <Icon name={issues ? 'circle-dot' : 'message-square'} className="size-4" />
        {issues ? '查看全部議題' : '查看全部討論'}
        <Icon name="chevron-right" className="ml-auto size-4" />
      </Link>
    </Group>
  )
}

function People({ user, q }: { user: string; q: string }) {
  const { data, loading, error, reload } = useWorkspace<{
    people: Array<string>
    teams: Array<{ org: string; team: string }>
  }>('directory:' + user + ':' + encodeURIComponent(q), () =>
    callWorkspace({ op: 'directorySearch', search: q }),
  )
  return (
    <Group title="組織成員與團隊">
      {loading ? (
        <p role="status" className={row}>
          搜尋中…
        </p>
      ) : error ? (
        <p role="alert" className={row}>
          {error}
          <Button onClick={reload}>重試</Button>
        </p>
      ) : (
        data && (
          <>
            {data.people.map((owner) => (
              <Link className={row} key={owner} to="/$owner" params={{ owner }}>
                <Icon name="user" className="size-4" />@{owner}
              </Link>
            ))}
            {data.teams.map(({ org, team }) => (
              <Link
                className={row}
                key={org + '/' + team}
                to="/orgs/$org/teams/$team"
                params={{ org, team }}
              >
                <Icon name="users" className="size-4" />
                {org}/{team}
              </Link>
            ))}
            {!data.people.length && !data.teams.length && (
              <p className={row}>沒有符合的成員或團隊</p>
            )}
          </>
        )
      )}
    </Group>
  )
}
