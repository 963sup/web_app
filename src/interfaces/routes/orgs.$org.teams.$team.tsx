import { TeamAssignments } from '../../modules/workforce/ui'
import { reviewAssignmentPay } from '../../modules/compensation/ui'
import { OrganizationTeamDetail } from '../../modules/team/ui'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/orgs/$org/teams/$team')({ component: TeamPage })

function TeamPage() {
  const { org, team } = Route.useParams()
  const router = useRouter()
  const { data, loading, error, reload } = useWorkspace(`team:${org}:${team}`, () =>
    callWorkspace({ op: 'team', org, team, action: 'view' }),
  )

  return (
    <PageLayout
      crumbs={[
        { label: org, to: '/' + org },
        { label: '團隊', to: '/' + org + '?section=teams' },
      ]}
      loading={loading}
      error={error}
    >
      <TeamAssignments org={org} team={team} submit={callWorkspace} reviewPay={reviewAssignmentPay}>
        {(renderJob, occupied) => (
          <OrganizationTeamDetail
            renderJob={renderJob}
            occupied={occupied}
            team={team}
            data={data}
            onMutate={async (action, target) => {
              await postIdentity({
                action: 'manage',
                operation: { op: 'team', org, team, action, target },
              })
              if (action === 'delete') {
                await router.navigate({ to: '/$owner', params: { owner: org } })
                return
              }
              reload()
            }}
          />
        )}
      </TeamAssignments>
    </PageLayout>
  )
}
