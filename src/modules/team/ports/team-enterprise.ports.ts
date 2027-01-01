import type { manageEnterpriseTeam } from '../domain/team-enterprise.services'
import type { EnterpriseTeamStore } from '../domain/team-enterprise.repositories'

export type { EnterpriseTeamMembership } from '../domain/team-enterprise.repositories'
export type EnterpriseTeams = EnterpriseTeamStore & {
  manageEnterpriseTeam: typeof manageEnterpriseTeam
}
