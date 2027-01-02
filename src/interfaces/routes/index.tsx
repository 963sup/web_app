import {
  ApprovalQueue,
  WorkHeader,
  WorkNavigation,
  WorkOrganizationSelect,
  parseWorkFilters,
  useMyWorkPage,
} from '../../modules/my-work/ui'
import { PersonalProjects } from '../../modules/project/ui'
import { PersonalRepositories } from '../../modules/collaboration/ui'
import { Login, Pin, QuickAccess } from '../../modules/identity/ui'
import type { LoginAccount } from '../../modules/identity/ui'
import type { DomainKey, MyWorkFiltersState } from '../../modules/my-work/ui'
import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Icon } from '@/interfaces/shadcn/icon'
import { Button } from '@/interfaces/shadcn/button'
import { LoadError } from '@/interfaces/shadcn/load-error'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity, sendWorkforce } from '../web/workspace-api'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'
import { Tools } from './-shell'

const validDomains = new Set<DomainKey>(['issues', 'discussions', 'projects', 'repository'])

type HomeSearch = Partial<MyWorkFiltersState> & { section?: DomainKey; org?: string }
export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const value = typeof search.section === 'string' ? search.section : undefined
    const section = value && validDomains.has(value as DomainKey) ? (value as DomainKey) : undefined
    return {
      ...(!section && typeof search.org === 'string' && search.org.length <= 39
        ? { org: search.org }
        : {}),
      ...(section ? { section } : {}),
      ...parseWorkFilters(search),
    }
  },
  component: Home,
})

function Home() {
  return (
    <div className="mx-auto grid w-full max-w-5xl min-w-0 gap-6 px-4 py-5 text-foreground sm:px-6 sm:py-6">
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => <WorkspaceHub key={account.userId} account={account} />}
      />
    </div>
  )
}

function WorkspaceHub({ account }: { account: LoginAccount }) {
  const searchParams = Route.useSearch()
  const navigate = useNavigate({ from: '/' })
  const { section = null, org, ...criteria } = searchParams
  const userId = account.userId
  const isWorkFeed = section === 'issues' || section === 'discussions'
  const feed = useMyWorkPage(
    userId,
    isWorkFeed ? section : null,
    criteria,
    callWorkspace,
    (search) => void navigate({ search, replace: true }),
  )
  const { data, loading, error, reload } = useWorkspace('home:' + userId, () =>
    callWorkspace({ op: 'home' }),
  )
  const organizations = data?.organizations ?? []
  const selected = organizations.find((o) => o.org === org)?.org ?? organizations.at(0)?.org
  const invalidate = useInvalidateWorkspace()
  const {
    personalRepos = [],
    sharedRepos = [],
    personalProjects = [],
    enterprises = [],
  } = data ?? {}
  const allRepos = [...personalRepos, ...sharedRepos]
  const handle = data?.handle ?? account.handle
  const selfSlug = handle ?? userId
  const avatarText =
    data?.profile?.avatar ||
    data?.profile?.displayName.slice(0, 2) ||
    handle?.slice(0, 2).toUpperCase() ||
    '我'

  return (
    <div className="grid min-w-0 gap-5">
      <WorkHeader
        profileLink={
          <Link
            to="/profile"
            aria-label="我的"
            className="grid size-11 place-items-center rounded-full hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          >
            <Avatar aria-hidden="true">
              <AvatarFallback className="font-semibold">{avatarText}</AvatarFallback>
            </Avatar>
          </Link>
        }
        section={section}
        loading={isWorkFeed ? feed.loading : loading}
        reload={
          isWorkFeed
            ? feed.refresh
            : () => {
                reload()
                invalidate('workday:' + userId)
              }
        }
      >
        {section ? <Pin /> : <Tools topic="我的工作" />}
      </WorkHeader>

      {section === null && (
        <div
          className={
            selected
              ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start'
              : 'grid gap-6'
          }
        >
          {error && <LoadError message={error} actionLabel="重新載入" onAction={reload} />}
          <div className="grid min-w-0 gap-5 empty:hidden">
            {selected && (
              <Workday
                org={selected}
                organizations={organizations}
                userId={userId}
                onChange={(next) => void navigate({ search: { org: next }, replace: true })}
              />
            )}
            <ApprovalQueue tasks={data?.approvals} />
          </div>
          <div className="grid min-w-0 gap-5">
            <QuickAccess />
            <QuickAccess list="shortcuts" />
            <WorkNavigation
              userId={userId}
              counts={
                data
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
          </div>
        </div>
      )}

      {feed.content}
      {section === 'projects' && (
        <PersonalProjects personalProjects={personalProjects} selfSlug={selfSlug} />
      )}
      {section === 'repository' && (
        <PersonalRepositories
          {...{ userId, allRepos, reload }}
          create={(operation) => postIdentity({ action: 'manage', operation })}
        />
      )}
    </div>
  )
}

function Workday({
  org,
  organizations,
  userId,
  onChange,
}: {
  org: string
  organizations: ReadonlyArray<{ org: string }>
  userId: string
  onChange: (org: string) => void
}) {
  const { data, loading, error, reload } = useWorkspace('workday:' + userId + ':' + org, () =>
    sendWorkforce({ action: 'workday', organizationId: org }),
  )
  const shift = data?.shift
  const clock = data?.elsewhere ? undefined : data?.clockInAt == null ? 'in' : 'out'
  const params = { owner: org }
  const date = new Intl.DateTimeFormat('zh-TW', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return (
    <section aria-label="我的出勤" className="min-w-0 overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <h2 className="shrink-0 font-semibold">我的出勤</h2>
        {organizations.length > 1 ? (
          <WorkOrganizationSelect {...{ org, organizations, onChange }} />
        ) : (
          <Link className="truncate text-sm text-primary" to="/$owner" params={params}>
            {org}
          </Link>
        )}
      </div>
      {loading && (
        <p role="status" className="p-5 text-sm text-muted-foreground">
          讀取班次與出勤狀態…
        </p>
      )}
      {error && (
        <div className="px-4 py-3">
          <LoadError
            message="無法取得出勤狀態，請重新整理或確認組織權限。"
            actionLabel="重試"
            onAction={reload}
          />
        </div>
      )}
      {data && (
        <div className="grid gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid gap-1">
              <p role="status" className="text-xl font-semibold">
                {clock === 'out' ? '上班中' : clock === 'in' ? '尚未上班' : '有進行中的出勤'}
              </p>
              {data.clockInAt !== null && (
                <p className="text-sm text-muted-foreground tabular-nums">
                  {date.format(data.clockInAt)} 上班
                </p>
              )}
            </div>
            <Button
              className="min-h-11 px-4"
              nativeButton={false}
              render={
                <Link to="/$owner" params={params} search={{ section: 'attendance', clock }} />
              }
            >
              {clock === 'out' ? '前往下班打卡' : clock === 'in' ? '前往上班打卡' : '查看出勤'}
              <Icon name="chevron-right" />
            </Button>
          </div>
          <Link
            className="flex min-h-12 items-center gap-3 rounded-lg text-sm hover:underline"
            to="/$owner"
            params={params}
            search={{ section: 'scheduling' }}
          >
            <Icon name="calendar" className="size-5 text-primary" />
            <span className="grid min-w-0 flex-1 gap-1">
              <span className="text-xs text-muted-foreground">
                {shift ? '最近班次 · ' + shift.team : '我的班表'}
              </span>
              <span className="font-medium tabular-nums">
                {shift
                  ? date.formatRange(shift.startAt, shift.endAt)
                  : '目前沒有進行中或即將開始的班次'}
              </span>
              {shift?.away && <span>與核准假期重疊，請確認班表</span>}
            </span>
            <Icon name="chevron-right" />
          </Link>
          <div className="grid grid-cols-2 gap-3 text-sm font-medium [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:justify-center [&_a]:gap-1 [&_a]:rounded-lg [&_a]:border [&_a]:hover:bg-muted">
            <Link to="/$owner" params={params} search={{ section: 'leave' }}>
              <Icon name="leave" />
              我要請假
            </Link>
            <Link
              to="/$owner"
              params={params}
              search={{ section: 'timesheet' }}
              className={
                data.missing ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300' : undefined
              }
            >
              {data.missing ? (
                <>
                  <span>缺卡 {data.missing} 筆</span>前往補登
                </>
              ) : (
                <>
                  <Icon name="checklist" />
                  工時紀錄
                </>
              )}
            </Link>
          </div>
        </div>
      )}
    </section>
  )
}
