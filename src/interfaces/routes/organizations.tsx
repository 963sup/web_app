import { createFileRoute } from '@tanstack/react-router'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { OrganizationDirectory } from '../../modules/organization/presentation/organization-governance.components'
import { loginProof, peekIdentitySession, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

type OrganizationsHomeSummary = {
  organizations?: Array<{ org: string; role: string }>
}

const manageIdentity = (operation: Record<string, string | number>) =>
  postIdentity({ action: 'manage', operation })

export const Route = createFileRoute('/organizations')({ component: OrganizationsPage })

function OrganizationsPage() {
  return (
    <PageLayout crumbs={[{ label: '組織' }]}>
      <Login
        initialAccount={peekIdentitySession()}
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => <OrganizationsBody key={account.userId} account={account} />}
      />
    </PageLayout>
  )
}

function OrganizationsBody({ account }: { account: LoginAccount }) {
  const home = useWorkspace<OrganizationsHomeSummary>('home:' + account.userId, () =>
    callWorkspace<OrganizationsHomeSummary>({ op: 'home' }),
  )
  const organizations = Array.isArray(home.data?.organizations) ? home.data.organizations : []

  return (
    <OrganizationDirectory
      organizations={organizations}
      loading={home.loading}
      onMutated={home.reload}
      post={manageIdentity}
    />
  )
}
