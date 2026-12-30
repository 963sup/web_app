import { createFileRoute } from '@tanstack/react-router'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { OrganizationDirectory } from '../../modules/organization/presentation/organization-governance.components'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

type OrganizationsHomeSummary = {
  organizations?: Array<{ org: string; role: string }>
}

const manageIdentity = (operation: Record<string, string | number>) =>
  postIdentity({ action: 'manage', operation })

export const Route = createFileRoute('/organizations')({
  validateSearch: (s: Record<string, unknown>): { create?: boolean } =>
    s.create === true ? { create: true } : {},
  component: OrganizationsPage,
})

function OrganizationsPage() {
  return (
    <PageLayout crumbs={[{ label: '組織' }]}>
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => <OrganizationsBody key={account.userId} account={account} />}
      />
    </PageLayout>
  )
}

function OrganizationsBody({ account }: { account: LoginAccount }) {
  const { create } = Route.useSearch()
  const navigate = Route.useNavigate()
  const home = useWorkspace<OrganizationsHomeSummary>('home:' + account.userId, () =>
    callWorkspace<OrganizationsHomeSummary>({ op: 'home' }),
  )
  const organizations = Array.isArray(home.data?.organizations) ? home.data.organizations : []

  return (
    <OrganizationDirectory
      creating={create === true}
      setCreating={(open) => void navigate({ search: open ? { create: true } : {}, replace: true })}
      organizations={organizations}
      loading={home.loading}
      onMutated={home.reload}
      post={manageIdentity}
    />
  )
}
