import { teams } from './adapters/team-organization.outbound'
import { manageTeam } from './domain/team-organization.services'
import { effective, permits } from './domain/team-organization.aggregates'

export { enterpriseTeams } from './adapters/team-enterprise.outbound'

export { listTeams } from './domain/team-organization.services'
export { teams }
export function teamDirectory(
  ...[db, tx]: [Parameters<typeof teams>[0], Parameters<typeof teams>[1]]
) {
  return { teams: (org: string) => teams(db, tx, org), manageTeam, effective, permits }
}
