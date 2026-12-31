import { Group, row } from '@/interfaces/shadcn/result-group'
import type { collaborationApi } from '../application/collaboration-api.dtos'
import type { RepoLinkItem } from '../application/collaboration-workspace.dtos'
import type { Value } from '../../../shared/primitives/schema'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { formatRelativeAge, formatUserLabel } from '@/interfaces/shadcn/format'

export function RecommendedRepos({
  user,
  load,
}: {
  user: string
  load: (input: {
    op: 'recommendedRepos'
  }) => Promise<Value<(typeof collaborationApi.recommendedRepos)['']['response']>>
}) {
  const result = useQuery({
    queryKey: ['workspace', 'recommendedRepos', user],
    queryFn: () => load({ op: 'recommendedRepos' }),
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
export function WeeklyTrending({
  user,
  load,
}: {
  user: string
  load: (input: {
    op: 'weeklyTrending'
  }) => Promise<Value<(typeof collaborationApi.weeklyTrending)['']['response']>>
}) {
  const trending = useQuery({
    queryKey: ['workspace', 'weeklyTrending', user],
    queryFn: () => load({ op: 'weeklyTrending' }),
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
export function RepositoryResults({ repos }: { repos: ReadonlyArray<RepoLinkItem> }) {
  return (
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
    </>
  )
}
export function StarActivity({
  item,
}: {
  item: { owner: string; name: string; user: string; createdAt: number }
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 px-4 py-3 text-sm wrap-anywhere">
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
        <span className="text-xs text-muted-foreground">{formatRelativeAge(item.createdAt)}</span>
      </div>
    </>
  )
}
