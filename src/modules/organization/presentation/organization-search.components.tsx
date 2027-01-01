import { Group, MenuRow, row } from '@/interfaces/shadcn/result-group'
import type { organizationApi } from '../application/organization-api.dtos'
import type { Value } from '../../../shared/primitives/schema'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

export function OrganizationResults({
  orgs,
  roles,
}: {
  orgs: ReadonlyArray<{ org: string; role?: string }>
  roles?: Record<string, string>
}) {
  return (
    <>
      {orgs.map((x) => (
        <Link key={'org:' + x.org} className={row} to="/$owner" params={{ owner: x.org }}>
          <MenuRow
            icon="building"
            tone="amber"
            label={x.org}
            hint={roles && x.role ? (roles[x.role] ?? x.role) : undefined}
          />{' '}
        </Link>
      ))}
    </>
  )
}

export function People({
  user,
  q,
  load,
}: {
  user: string
  q: string
  load: (input: {
    op: 'directorySearch'
    search: string
  }) => Promise<Value<(typeof organizationApi.directorySearch)['']['response']>>
}) {
  const {
    data,
    isPending: loading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['workspace', 'directory', user, encodeURIComponent(q)],
    queryFn: () => load({ op: 'directorySearch', search: q }),
    enabled: typeof window !== 'undefined',
  })
  const error = isError ? '無法載入此頁面，請確認登入狀態、網址與存取權限。' : ''
  return (
    <Group title="組織成員與團隊">
      {loading ? (
        <p role="status" className={row}>
          搜尋中…
        </p>
      ) : error ? (
        <p role="alert" className={row}>
          {error}
          <Button onClick={() => void refetch()}>重試</Button>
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
