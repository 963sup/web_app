import { createFileRoute } from '@tanstack/react-router'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import { OrganizationGovernancePanel } from '../../modules/organization/presentation/organization-governance.components'
import { loginProof, peekIdentitySession, sendIdentity } from '../web/identity-login'
import { postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/profile/security')({ component: Security })
function Security() {
  return (
    <PageLayout crumbs={[{ label: '我的', to: '/profile' }, { label: '帳號安全' }]}>
      <Login
        security
        initialAccount={peekIdentitySession()}
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => (
          <OrganizationGovernancePanel
            security
            userId={account.userId}
            post={(operation) => postIdentity({ action: 'manage', operation })}
          />
        )}
      />
    </PageLayout>
  )
}
