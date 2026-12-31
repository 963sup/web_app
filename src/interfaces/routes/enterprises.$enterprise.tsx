import type {
  EnterpriseAuditEntry,
  EnterpriseDetailView,
  EnterpriseRosterMember,
  EnterpriseTeamCandidate,
} from '../../modules/enterprise/application/enterprise-workspace.dtos'
import { createFileRoute } from '@tanstack/react-router'
import { EnterpriseDetail } from '../../modules/enterprise/presentation/enterprise-detail.components'
import type { EnterpriseSection } from '../../modules/enterprise/presentation/enterprise-detail.components'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

const validSections = new Set<EnterpriseSection>([
  'repos',
  'orgs',
  'teams',
  'owners',
  'policies',
  'audit',
])

export const Route = createFileRoute('/enterprises/$enterprise')({
  validateSearch: (search: Record<string, unknown>): { section?: EnterpriseSection } => {
    const value = typeof search.section === 'string' ? search.section : undefined
    return value && validSections.has(value as EnterpriseSection)
      ? { section: value as EnterpriseSection }
      : {}
  },
  component: EnterprisePage,
})

function EnterprisePage() {
  const { enterprise } = Route.useParams()
  const { section = null } = Route.useSearch()
  const { data, loading, error, reload } = useWorkspace<EnterpriseDetailView>(
    'enterprise:' + enterprise,
    () => callWorkspace<EnterpriseDetailView>({ op: 'enterprise', enterprise, action: 'details' }),
  )

  return (
    <PageLayout crumbs={[{ label: '企業', to: '/enterprises' }]} loading={loading} error={error}>
      {data && (
        <EnterpriseDetail
          slug={enterprise}
          section={section}
          data={data}
          onMutate={async (payload) => {
            await postIdentity({
              action: 'manage',
              operation: { op: 'enterprise', enterprise, ...payload },
            })
            reload()
          }}
          onLoadRoster={(team) =>
            callWorkspace<Array<EnterpriseRosterMember>>({
              op: 'enterprise',
              enterprise,
              action: 'roster',
              team,
            })
          }
          onLoadCandidates={(team, org) =>
            postIdentity<Array<EnterpriseTeamCandidate>>({
              action: 'manage',
              operation: {
                op: 'enterprise',
                enterprise,
                action: 'teamCandidates',
                team,
                org,
              },
            })
          }
          onLoadAudit={() =>
            callWorkspace<Array<EnterpriseAuditEntry>>({
              op: 'audit',
              scopeKind: 'enterprise',
              scopeId: enterprise,
            })
          }
        />
      )}
    </PageLayout>
  )
}
