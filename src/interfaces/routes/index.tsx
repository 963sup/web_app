import { Button } from '@/interfaces/shadcn/button'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Repositories } from '../../modules/collaboration/presentation/collaboration-repositories.components'
import { Enterprises } from '../../modules/enterprise/presentation/enterprise-enterprises.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import { loginProof, sendIdentity } from '../web/identity-login'
import { OrganizationGovernancePanel } from '../../modules/organization/presentation/organization-governance.components'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

const manageIdentity = (operation: Record<string, string | number>) =>
  postIdentity({ action: 'manage', operation })

export const Route = createFileRoute('/')({ component: Home })

function HomeWorkspaceBar({ userId }: { userId: string }) {
  const { data } = useWorkspace<HomeSummary>('home:' + userId, () =>
    callWorkspace<HomeSummary>({ op: 'home' }),
  )
  if (!data || !Array.isArray(data.organizations)) return null
  return <HomeSummaryBar data={data} />
}

function Home() {
  return (
    <main className="mx-auto grid w-full max-w-5xl min-w-0 gap-6 px-4 py-6 text-foreground sm:px-6">
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(userId) => (
          <div className="grid min-w-0 gap-5">
            <h1 className="text-2xl font-semibold tracking-tight">工作區</h1>
            <HomeWorkspaceBar key={'bar:' + userId} userId={userId} />
            <OrganizationGovernancePanel
              key={userId}
              userId={userId}
              post={manageIdentity}
              renderModules={({ org, selected, owner, post }) => (
                <div className="grid min-w-0 gap-5">
                  <Repositories
                    key={selected ? org : userId + ':'}
                    org={selected ? org : ''}
                    user={userId}
                    owner={owner}
                    post={post}
                  />
                  <Separator />
                  <Enterprises
                    post={post}
                    renderRepositories={(scope) => (
                      <Repositories
                        key={scope}
                        org={scope}
                        user={userId}
                        owner={false}
                        post={post}
                      />
                    )}
                  />
                </div>
              )}
            />
          </div>
        )}
      />
    </main>
  )
}

type HomeSummary = {
  userId: string
  handle: string | null
  unreadNotifications?: number
  organizations: Array<{ org: string; role: string }>
  personalRepos: Array<{ owner: string; name: string; permission: string }>
  sharedRepos: Array<{ owner: string; name: string; permission: string }>
  personalProjects: Array<{ number: number; title: string; closed: boolean }>
  enterprises: Array<string>
}

function HomeSummaryBar({ data }: { data: HomeSummary }) {
  const selfSlug = data.handle ?? data.userId
  const allRepos = [...data.personalRepos, ...data.sharedRepos]
  const hasSecondary =
    allRepos.length > 0 || data.personalProjects.length > 0 || data.enterprises.length > 0

  return (
    <section
      aria-label="我的工作區"
      className="grid gap-4 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">我的工作區</h2>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          role="link"
          className="shrink-0 whitespace-nowrap"
          render={<Link to="/$owner" params={{ owner: selfSlug }} />}
        >
          個人空間 /{selfSlug}
        </Button>
      </div>

      {data.organizations.length > 0 ? (
        <div className="grid gap-2">
          <p className="text-xs font-medium text-muted-foreground">組織空間</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.organizations.map((o) => (
              <Link
                key={o.org}
                to="/$owner"
                params={{ owner: o.org }}
                className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 text-sm transition-colors hover:bg-muted/60"
              >
                <span className="min-w-0 truncate font-medium">
                  /{o.org}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {o.role === 'owner' ? '擁有者' : '成員'}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground whitespace-nowrap">
                  出勤・薪資帶 →
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          尚未加入組織，可在下方建立組織或查看收到的邀請。
        </p>
      )}

      {hasSecondary && (
        <>
          <Separator />
          <div className="grid gap-3 sm:grid-cols-3">
            {allRepos.length > 0 && (
              <div className="grid content-start gap-1.5">
                <p className="text-xs font-medium text-muted-foreground">儲存庫</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  {allRepos.map((r) => (
                    <Link
                      key={r.owner + '/' + r.name}
                      to="/$owner/$repo"
                      params={{ owner: r.owner, repo: r.name }}
                      className="text-foreground underline-offset-4 hover:underline"
                    >
                      {r.owner}/{r.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {data.enterprises.length > 0 && (
              <div className="grid content-start gap-1.5">
                <p className="text-xs font-medium text-muted-foreground">企業</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  {data.enterprises.map((ent) => (
                    <Link
                      key={ent}
                      to="/enterprises/$enterprise"
                      params={{ enterprise: ent }}
                      className="text-foreground underline-offset-4 hover:underline"
                    >
                      /enterprises/{ent}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {data.personalProjects.length > 0 && (
              <div className="grid content-start gap-1.5">
                <p className="text-xs font-medium text-muted-foreground">個人專案</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  {data.personalProjects.map((p) => (
                    <Link
                      key={'p:' + p.number}
                      to="/users/$owner/projects/$number"
                      params={{ owner: selfSlug, number: String(p.number) }}
                      className="text-foreground underline-offset-4 hover:underline"
                    >
                      #{p.number} {p.title}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
