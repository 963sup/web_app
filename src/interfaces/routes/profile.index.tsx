import { createFileRoute } from '@tanstack/react-router'
import { IdentityHandleForm } from '../../modules/identity/presentation/identity-handle.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { IdentityProfile } from '../../modules/identity/presentation/identity-profile.components'
import {
  clearIdentityCache,
  loginProof,
  peekIdentitySession,
  sendIdentity,
} from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

type ProfileHomeSummary = {
  organizations?: Array<{ org: string; role: string }>
  personalRepos?: Array<{ owner: string; name: string; permission: string }>
  personalProjects?: Array<{ number: number; title: string; closed: boolean }>
  enterprises?: Array<string>
}

export const Route = createFileRoute('/profile/')({ component: Profile })

function Profile() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-5 sm:px-6 sm:py-6">
      <Login
        initialAccount={peekIdentitySession()}
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => <ProfileBody key={account.userId} account={account} />}
      />
    </main>
  )
}

function ProfileBody({ account }: { account: LoginAccount }) {
  const home = useWorkspace<ProfileHomeSummary>('home:' + account.userId, () =>
    callWorkspace<ProfileHomeSummary>({ op: 'home' }),
  )

  const handle = account.handle ?? null
  const organizations = Array.isArray(home.data?.organizations) ? home.data.organizations : []
  const personalRepos = Array.isArray(home.data?.personalRepos) ? home.data.personalRepos : []
  const personalProjects = Array.isArray(home.data?.personalProjects)
    ? home.data.personalProjects
    : []
  const enterprises = Array.isArray(home.data?.enterprises) ? home.data.enterprises : []

  return (
    <IdentityProfile
      selfSlug={handle ?? account.userId}
      handle={handle}
      providers={account.providers}
      organizations={organizations}
      enterprises={enterprises}
      personalRepos={personalRepos}
      personalProjectCount={personalProjects.length}
    >
      <details className="rounded-xl border border-border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">個人代號</summary>
        <div className="pt-3">
          <IdentityHandleForm
            currentHandle={handle}
            onClaim={async (nextHandle) => {
              const result = await callWorkspace<{ handle: string }>({
                op: 'claimHandle',
                handle: nextHandle,
              })
              clearIdentityCache()
              window.dispatchEvent(new Event('identity-session-changed'))
              home.reload()
              return result
            }}
          />
        </div>
      </details>
    </IdentityProfile>
  )
}
