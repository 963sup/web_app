import { teams } from './adapters/team-organization.outbound'
import { manageTeam } from './domain/team-organization.services'

export { enterpriseTeams } from './adapters/team-enterprise.outbound'

export { listTeams } from './domain/team-organization.services'
export { teams }
export function teamDirectory(
  db: Parameters<typeof teams>[0],
  tx: Parameters<typeof teams>[1],
  delegated?: (org: string, key: string) => Promise<boolean>,
) {
  return {
    teams(org: string) {
      const store = teams(db, tx, org)
      if (delegated) store.delegated = async (team) => delegated(org, await store.version(team))
      return store
    },
    manageTeam,
  }
}
