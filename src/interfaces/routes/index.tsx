import { Link, createFileRoute } from '@tanstack/react-router'
import { createClientOnlyFn } from '@tanstack/react-start'
import { Repositories } from '../../modules/collaboration/presentation/collaboration-repositories.components'
import { Enterprises } from '../../modules/enterprise/presentation/enterprise-enterprises.components'
import { IdentityHandleForm } from '../../modules/identity/presentation/identity-handle.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginProvider } from '../../modules/identity/presentation/identity-login.components'
import { Attendance } from '../../modules/operations/presentation/operations-attendance.components'
import { Resources } from '../../modules/operations/presentation/operations-resources.components'
import { OrganizationGovernancePanel } from '../../modules/organization/presentation/organization-governance.components'
import { title } from '../i18n/generated/messages.js'
import { callWorkspace } from '../web/workspace-api'
import type { ReactNode } from 'react'
import { useWorkspace } from './__root'

const loginProof = createClientOnlyFn(
  async (provider: LoginProvider, used?: ReadonlySet<string>) => {
    if (provider === 'firebase') return (await import('../web/login.client')).loginProof()
    if (provider === 'line') return (await import('../line/mini-app/login.client')).loginProof(used)
    return (await import('../telegram/mini-app/login.client')).loginProof(used)
  },
)

export const Route = createFileRoute('/')({ component: Home })

function HomeWorkspaceBar({ userId }: { userId: string }) {
  const { data, reload } = useWorkspace<HomeSummary>('home:' + userId, () =>
    callWorkspace<HomeSummary>({ op: 'home' }),
  )
  if (!data || !Array.isArray(data.organizations)) return null
  return (
    <HomeSummaryBar
      data={data}
      handleSlot={
        <IdentityHandleForm
          currentHandle={data.handle}
          onClaim={async (nextHandle) => {
            const res = await callWorkspace<{ handle: string }>({
              op: 'claimHandle',
              handle: nextHandle,
            })
            reload()
            return res
          }}
        />
      }
    />
  )
}

function Home() {
  return (
    <main className="grid min-h-screen place-items-center content-center gap-6 bg-slate-950 p-5 text-white">
      <h1>{title({}, { locale: 'zh-TW' })}</h1>
      <Login
        loginProof={loginProof}
        panel={(userId) => (
          <div className="grid gap-4">
            <HomeWorkspaceBar key={'bar:' + userId} userId={userId} />
            <OrganizationGovernancePanel
              key={userId}
              userId={userId}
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
                  <Attendance
                    key={'duty:' + org + owner}
                    org={selected ? org : ''}
                    admin={selected && owner}
                    post={post}
                  />
                  <Resources
                    key={'ops:' + org + owner}
                    org={selected ? org : ''}
                    admin={selected && owner}
                    post={post}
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

function HomeSummaryBar({ data, handleSlot }: { data: HomeSummary; handleSlot?: ReactNode }) {
  const selfSlug = data.handle ?? data.userId

  return (
    <div className="grid gap-3 rounded-xl border border-slate-700 bg-slate-800/60 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>工作區網址</strong>
        <div className="flex items-center gap-2">
          <Link
            to="/notifications"
            className="rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            通知{(data.unreadNotifications ?? 0) > 0 ? ` (${data.unreadNotifications})` : ''}
          </Link>
          <Link
            to="/$owner"
            params={{ owner: selfSlug }}
            className="rounded bg-slate-700 px-2.5 py-1 text-xs text-white hover:bg-slate-600"
          >
            /{selfSlug}
          </Link>
        </div>
      </div>
      {handleSlot}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {data.organizations.map((o) => (
          <Link
            key={o.org}
            to="/$owner"
            params={{ owner: o.org }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            /{o.org}
          </Link>
        ))}
        {data.personalRepos.map((r) => (
          <Link
            key={r.owner + '/' + r.name}
            to="/$owner/$repo"
            params={{ owner: r.owner, repo: r.name }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            {r.owner}/{r.name}
          </Link>
        ))}
        {data.sharedRepos.map((r) => (
          <Link
            key={'s:' + r.owner + '/' + r.name}
            to="/$owner/$repo"
            params={{ owner: r.owner, repo: r.name }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            {r.owner}/{r.name}
          </Link>
        ))}
        {data.personalProjects.map((p) => (
          <Link
            key={'p:' + p.number}
            to="/users/$owner/projects/$number"
            params={{ owner: selfSlug, number: String(p.number) }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            #{p.number} {p.title}
          </Link>
        ))}
        {data.enterprises.map((ent) => (
          <Link
            key={ent}
            to="/enterprises/$enterprise"
            params={{ enterprise: ent }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            /enterprises/{ent}
          </Link>
        ))}
      </div>
    </div>
  )
}
