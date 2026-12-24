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
          <div className="grid min-w-0 gap-4">
            <h1 className="text-2xl font-semibold">工作區</h1>
            <HomeWorkspaceBar key={'bar:' + userId} userId={userId} />
            <OrganizationGovernancePanel
              key={userId}
              userId={userId}
              post={manageIdentity}
              renderModules={({ org, selected, owner, post }) => (
                <>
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
                  <Repositories
                    key={selected ? org : userId + ':'}
                    org={selected ? org : ''}
                    user={userId}
                    owner={owner}
                    post={post}
                  />
                </>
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

  return (
    <div className="grid gap-3 rounded-xl border border-border bg-muted/60 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>我的工作區</strong>
        <div className="flex items-center gap-2">
          <Link
            to="/$owner"
            params={{ owner: selfSlug }}
            className="rounded bg-secondary px-2.5 py-1 text-xs text-foreground hover:bg-accent"
          >
            /{selfSlug}
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 text-xs">
        {data.organizations.map((o) => (
          <Link
            key={o.org}
            to="/$owner"
            params={{ owner: o.org }}
            className="rounded border border-input px-2 py-1 hover:bg-secondary"
          >
            /{o.org}
          </Link>
        ))}
        {data.personalRepos.map((r) => (
          <Link
            key={r.owner + '/' + r.name}
            to="/$owner/$repo"
            params={{ owner: r.owner, repo: r.name }}
            className="rounded border border-input px-2 py-1 hover:bg-secondary"
          >
            {r.owner}/{r.name}
          </Link>
        ))}
        {data.sharedRepos.map((r) => (
          <Link
            key={'s:' + r.owner + '/' + r.name}
            to="/$owner/$repo"
            params={{ owner: r.owner, repo: r.name }}
            className="rounded border border-input px-2 py-1 hover:bg-secondary"
          >
            {r.owner}/{r.name}
          </Link>
        ))}
        {data.personalProjects.map((p) => (
          <Link
            key={'p:' + p.number}
            to="/users/$owner/projects/$number"
            params={{ owner: selfSlug, number: String(p.number) }}
            className="rounded border border-input px-2 py-1 hover:bg-secondary"
          >
            #{p.number} {p.title}
          </Link>
        ))}
        {data.enterprises.map((ent) => (
          <Link
            key={ent}
            to="/enterprises/$enterprise"
            params={{ enterprise: ent }}
            className="rounded border border-input px-2 py-1 hover:bg-secondary"
          >
            /enterprises/{ent}
          </Link>
        ))}
      </div>
    </div>
  )
}
