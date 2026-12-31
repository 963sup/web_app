import { Group, row } from '@/interfaces/shadcn/result-group'
import type { MyWorkFeedDto, MyWorkKind } from '../application/my-work-feed.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { formatUserLabel } from '@/interfaces/shadcn/format'

export function WorkResults({
  kind,
  user,
  q,
  load,
}: {
  kind: MyWorkKind
  user: string
  q: string
  load: (input: {
    op: 'myWork'
    kind: MyWorkKind
    search: string
    state: 'all'
    scope: 'all'
    limit: number
  }) => Promise<MyWorkFeedDto>
}) {
  const issues = kind === 'issues'
  const feed = useQuery({
    queryKey: ['workspace', 'explore', user, kind, encodeURIComponent(q)],
    queryFn: () => load({ op: 'myWork', kind, search: q, state: 'all', scope: 'all', limit: 5 }),
    enabled: Boolean(q) && typeof window !== 'undefined',
  })
  return (
    <Group title={issues ? '議題' : '討論'}>
      {feed.isLoading ? (
        <p role="status" className={row}>
          搜尋中…
        </p>
      ) : feed.isError ? (
        <p role="alert">
          無法載入此頁面，請確認登入狀態、網址與存取權限。
          <Button onClick={() => void feed.refetch()}>重試</Button>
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
      {!feed.isError && feed.data?.items.length === 0 && <p className={row}>沒有符合的結果</p>}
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
