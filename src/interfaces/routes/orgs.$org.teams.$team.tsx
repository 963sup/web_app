import { createFileRoute, useRouter } from '@tanstack/react-router'
import { OrganizationTeamDetail } from '../../modules/organization/presentation/organization-team-detail.components'
import type { TeamView } from '../../modules/organization/presentation/organization-team-detail.components'
import { callWorkspace, postIdentity } from '../web/workspace-api'
import { PageLayout } from './-shell'
import { useWorkspace } from './-workspace'

export const Route = createFileRoute('/orgs/$org/teams/$team')({ component: TeamPage })

function TeamPage() {
  const { org, team } = Route.useParams()
  const router = useRouter()
  const { data, loading, error, reload } = useWorkspace<TeamView>(`team:${org}:${team}`, () =>
    callWorkspace<TeamView>({ op: 'team', org, team, action: 'view' }),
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
      <OrganizationTeamDetail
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
    </PageLayout>
  )
}
