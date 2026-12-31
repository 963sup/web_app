import { createFileRoute } from '@tanstack/react-router'
import { EnterpriseDirectory } from '../../modules/enterprise/presentation/enterprise-directory.components'
import { Login } from '../../modules/identity/presentation/identity-login.components'
import type { LoginAccount } from '../../modules/identity/presentation/identity-login.components'
import { loginProof, sendIdentity } from '../web/identity-login'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/enterprises/')({
  validateSearch: (s: Record<string, unknown>): { create?: boolean } =>
    s.create === true ? { create: true } : {},
  component: EnterprisesPage,
})

function EnterprisesPage() {
  return (
    <PageLayout crumbs={[]}>
      <Login
        loginProof={loginProof}
        send={sendIdentity}
        panel={(account) => <EnterprisesBody key={account.userId} account={account} />}
      />
    </PageLayout>
  )
}

function EnterprisesBody({ account }: { account: LoginAccount }) {
  const { create } = Route.useSearch()
  const navigate = Route.useNavigate()
  const home = useWorkspace('home:' + account.userId, () => callWorkspace({ op: 'home' }))
  const enterprises = Array.isArray(home.data?.enterprises) ? home.data.enterprises : []

  return (
    <EnterpriseDirectory
      userId={account.userId}
      creating={create === true}
      setCreating={(open) => void navigate({ search: open ? { create: true } : {}, replace: true })}
      enterprises={enterprises}
      loading={home.loading}
      onMutate={async (payload) => {
        await postIdentity({
          action: 'manage',
          operation: { op: 'enterprise', ...payload },
        })
        home.reload()
      }}
      onLoadOrgCandidates={() =>
        postIdentity({
          action: 'manage',
          operation: { op: 'enterprise', action: 'affiliationCandidates' },
        })
      }
    />
  )
}
