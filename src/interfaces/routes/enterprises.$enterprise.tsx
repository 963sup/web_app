import { createFileRoute } from '@tanstack/react-router'
import { EnterpriseDetail } from '../../modules/enterprise/presentation/enterprise-detail.components'
import type { EnterpriseDetailView } from '../../modules/enterprise/presentation/enterprise-detail.components'
import { callWorkspace } from '../app/workspace-api'
import { Shell } from '../components/workspace-shell'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/enterprises/$enterprise')({ component: EnterprisePage })

function EnterprisePage() {
  const { enterprise } = Route.useParams()
  const { data, loading, error } = useWorkspace<EnterpriseDetailView>(
    'enterprise:' + enterprise,
    () => callWorkspace<EnterpriseDetailView>({ op: 'enterprise', enterprise, action: 'details' }),
  )

  return (
    <Shell
      crumbs={[{ label: 'enterprises' }, { label: enterprise }]}
      loading={loading}
      error={error}
    >
      {data && <EnterpriseDetail data={data} />}
    </Shell>
  )
}
