import { createFileRoute } from '@tanstack/react-router'
import { createClientOnlyFn } from '@tanstack/react-start'
import { Repositories } from '../../modules/collaboration/presentation/collaboration-repositories.components'
import { Enterprises } from '../../modules/enterprise/presentation/enterprise-enterprises.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginProvider } from '../../modules/identity/presentation/identity-login.components'
import { Attendance } from '../../modules/operations/presentation/operations-attendance.components'
import { Resources } from '../../modules/operations/presentation/operations-resources.components'
import { OrganizationGovernancePanel } from '../../modules/organization/presentation/organization-governance.components'
import { title } from '../app/i18n/generated/messages.js'
import { HomeBar } from '../app/workspace-home-bar'

const loginProof = createClientOnlyFn(async (provider: LoginProvider, used?: ReadonlySet<string>) =>
  (await import('../app/bootstrap.client')).loginProof(provider, used),
)

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="grid min-h-screen place-items-center content-center gap-6 bg-slate-950 p-5 text-white">
      <h1>{title({}, { locale: 'zh-TW' })}</h1>
      <Login
        loginProof={loginProof}
        panel={(userId) => (
          <div className="grid gap-4">
            <HomeBar key={'bar:' + userId} userId={userId} />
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
