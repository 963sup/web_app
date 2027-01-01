import type { Teams } from '../domain/team-organization.repositories'
import type { ancestry, permits } from '../domain/team-organization.aggregates'
import type { manageTeam } from '../domain/team-organization.services'

export type { TeamInput } from '../domain/team-organization.services'
export type TeamDirectory = {
  teams: (org: string) => Teams
  ancestry: typeof ancestry
  permits: typeof permits
  manageTeam: typeof manageTeam
}
export type StaffingTeams = Pick<Teams, 'all' | 'configure' | 'direct'>
