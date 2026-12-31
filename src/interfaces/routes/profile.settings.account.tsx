import { createFileRoute } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import { IdentityAccountSettings } from '../../modules/identity/presentation/identity-handle.components'
import { identitySessionQueryKey } from '../../modules/identity/presentation/identity-session.query-options'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useInvalidateWorkspace } from './-workspace'

export const Route = createFileRoute('/profile/settings/account')({ component: Account })

function Account() {
  const client = useQueryClient()
  const invalidate = useInvalidateWorkspace()
  return (
    <PageLayout
      crumbs={[
        { label: '我的', to: '/profile' },
        { label: '設定', to: '/profile/settings' },
        { label: '帳號' },
      ]}
    >
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => (
          <IdentityAccountSettings
            key={account.userId}
            currentHandle={account.handle ?? null}
            onClaim={async (handle) => {
              const result = await callWorkspace({ op: 'claimHandle', handle })
              await client.invalidateQueries({ queryKey: identitySessionQueryKey })
              invalidate()
              return result
            }}
          />
        )}
      />
    </PageLayout>
  )
}
