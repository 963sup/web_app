import { createFileRoute } from '@tanstack/react-router'
import { IdentityProfile } from '../../modules/identity/presentation/identity-profile.components'
import { IdentityHandleForm } from '../../modules/identity/presentation/identity-handle.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/profile/')({ component: Profile })
function Profile() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 sm:px-6">
      <Login loginProof={loginProof} send={sendIdentity} panel={() => <ProfileBody />} />
    </main>
  )
}
function ProfileBody() {
  const account = useWorkspace<{ handle?: string; providers: Array<string> }>('profile', () =>
    postIdentity({ action: 'current' }),
  )
  return (
    <IdentityProfile
      handle={account.data?.handle ?? null}
      providers={account.data?.providers ?? []}
    >
      <details className="rounded-lg border p-3">
        <summary>個人代號</summary>
        <div className="pt-3">
          <IdentityHandleForm
            currentHandle={account.data?.handle ?? null}
            onClaim={async (handle) => {
              const result = await callWorkspace<{ handle: string }>({ op: 'claimHandle', handle })
              account.reload()
              return result
            }}
          />
        </div>
      </details>
    </IdentityProfile>
  )
}
