import { createFileRoute } from '@tanstack/react-router'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import { AccountSecurityPanel } from '../../modules/identity/presentation/identity-security.components'
import { loginProof, sendIdentity } from '../web/identity-login'
import { postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/profile/settings/security')({ component: Security })
function Security() {
  return (
    <PageLayout
      crumbs={[
        { label: '我的', to: '/profile' },
        { label: '設定', to: '/profile/settings' },
        { label: '帳號安全' },
      ]}
    >
      <Login
        security
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => (
          <AccountSecurityPanel
            userId={account.userId}
            post={(operation) => postIdentity({ action: 'manage', operation })}
          />
        )}
      />
    </PageLayout>
  )
}
