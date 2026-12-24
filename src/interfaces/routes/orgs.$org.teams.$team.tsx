import { createFileRoute } from '@tanstack/react-router'
import { OrganizationTeamDetail } from '../../modules/organization/presentation/organization-team-detail.components'
import type { TeamView } from '../../modules/organization/presentation/organization-team-detail.components'
import { callWorkspace } from '../app/workspace-api'
import { Shell } from '../components/workspace-shell'
import { useWorkspace } from '../hooks/use-workspace'

export const Route = createFileRoute('/orgs/$org/teams/$team')({ component: TeamPage })

function TeamPage() {
  const { org, team } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<TeamView>(`team:${org}:${team}`, () =>
    callWorkspace<TeamView>({ op: 'team', org, team, action: 'view' }),
  )

  return (
    <Shell
      crumbs={[{ label: org, to: '/' + org }, { label: 'teams' }, { label: team }]}
      loading={loading}
      error={error}
    >
      <OrganizationTeamDetail
        org={org}
        team={team}
        data={data}
        onMutate={async (action, target) => {
          await callWorkspace({ op: 'team', org, team, action, target })
          reload()
        }}
      />
    </Shell>
  )
}
