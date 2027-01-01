import { useQuery } from '@tanstack/react-query'
import { Group, row } from '@/interfaces/shadcn/result-group'
import { formatUserLabel } from '@/interfaces/shadcn/format'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import { handle } from '../../../shared/primitives/handle'

function resourceTarget(term: string) {
  const path = term.startsWith(location.origin + '/') ? term.slice(location.origin.length) : term
  const match =
    /^\/([a-z0-9-]{1,39})\/([-a-z0-9_.]{1,100})(?:\/(issues|discussions)\/([1-9]\d*))?\/?$/i.exec(
      path,
    )
  if (!match) return null
  const [, slug, repo, kind, number] = match
  if (repo === '.' || repo === '..' || (number && !Number.isSafeInteger(Number(number))))
    return null
  try {
    const owner = handle(slug)
    if (['profile', 'ai', 'organizations'].includes(owner)) return null
    return { owner, repo, kind, number }
  } catch {
    return null
  }
}

/** Cross-workspace search header supporting keyword queries and direct internal resource URL jumps. */
export function ExploreSearchHeader({
  q,
  pinAction,
  recentPanel,
}: {
  q: string
  pinAction?: ReactNode
  recentPanel?: ReactNode
}) {
  const navigate = useNavigate({ from: '/explore' })
  const [invalid, setInvalid] = useState(false)
  const [empty, setEmpty] = useState(!q)

  return (
    <>
      <header className="sticky top-0 z-20 grid gap-3 bg-background/95 pb-3 backdrop-blur">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">探索</h1>
          <div className="flex">
            {pinAction}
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
          onSubmit={submitForm((element) => {
            const term = formValue(element, 'q')
            if (/^(?:[a-z][a-z0-9+.-]*:\/\/|https?:|javascript:|data:|[/\\])/i.test(term)) {
              const target = resourceTarget(term)
              if (!target) return setInvalid(true)
              const { owner, repo, kind, number } = target
              if (number)
                void navigate({
                  to:
                    kind.toLowerCase() === 'discussions'
                      ? '/$owner/$repo/discussions/$number'
                      : '/$owner/$repo/issues/$number',
                  params: { owner, repo, number },
                })
              else void navigate({ to: '/$owner/$repo', params: { owner, repo } })
              return
            }
            void navigate({ search: term ? { q: term.slice(0, 80) } : {} })
          })}
        >
          <Icon name="search" className="size-4 text-muted-foreground" />
          <Input
            key={q}
            type="search"
            name="q"
            aria-label="搜尋工作區"
            placeholder="搜尋或貼上儲存庫、議題、討論網址"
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
        {invalid && <p role="alert">僅支援本站儲存庫、議題或討論網址。</p>}
        {q && (
          <Link className="text-sm text-primary wrap-anywhere" to="/explore">
            清除搜尋「{q}」
          </Link>
        )}
      </header>
      {empty && recentPanel}
    </>
  )
}

export function ActivityFeed<T>({
  user,
  load,
  render,
}: {
  user: string
  load: () => Promise<{ items: Array<T> }>
  render: (item: T) => ReactNode
}) {
  const feed = useQuery({
    queryKey: ['workspace', 'activityFeed', user],
    queryFn: load,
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
        feed.data.items.map(render)
      )}
    </Group>
  )
}
export function exploreMatches<
  TRepo extends { owner: string; name: string },
  TProject extends { title: string },
  TOrg extends { org: string },
>(
  data: {
    personalRepos: Array<TRepo>
    sharedRepos: Array<TRepo>
    personalProjects: Array<TProject>
    organizations: Array<TOrg>
    enterprises: Array<string>
  } | null,
  q: string,
) {
  const term = q.toLowerCase()
  const matches = (name: string) => name.toLowerCase().includes(term)
  const repos = [...(data?.personalRepos ?? []), ...(data?.sharedRepos ?? [])].filter((x) =>
    matches(formatUserLabel(x.owner) + '/' + x.name),
  )
  const projects = data?.personalProjects.filter((x) => matches(x.title)) ?? []
  const orgs = data?.organizations.filter((x) => matches(x.org)) ?? []
  const enterprises = data?.enterprises.filter(matches) ?? []

  return {
    repos,
    projects,
    orgs,
    enterprises,
    empty: repos.length + projects.length + orgs.length + enterprises.length === 0,
  }
}
