import { manageEnterpriseTeam } from '../domain/team-enterprise.services'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { canonicalSlug, invariant, uuidV4 } from '../../../shared/primitives/values'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { EnterpriseTeams } from '../ports/team-enterprise.ports'

type Row = Record<string, unknown>
function teamRecord(id: string, r: Row) {
  invariant(id === r.team)
  const team = canonicalSlug(id)
  invariant(team === id)
  return team
}
function teamMembership(id: string, r: Row) {
  const { team, user, link, membership, org } = r
  invariant(typeof team === 'string')
  const normalizedTeam = canonicalSlug(team)
  invariant(
    normalizedTeam === team &&
      typeof user === 'string' &&
      id === team + '_' + uuidV4(user) &&
      typeof org === 'string' &&
      canonicalSlug(org) === org &&
      typeof link === 'string' &&
      typeof membership === 'string',
  )
  return {
    team: normalizedTeam,
    org,
    user,
    link: uuidV4(link),
    membership: uuidV4(membership),
  }
}

export function enterpriseTeams(db: Database, tx: Transaction): EnterpriseTeams {
  const records = db.collection('enterprises')
  const teams = (slug: string) => records.doc(slug).collection('teams')
  const seats = (slug: string) => records.doc(slug).collection('seats')
  return {
    manageEnterpriseTeam,
    async teams(slug) {
      return (await tx.get(teams(slug))).docs.map((d) => requiredSnapshot(d, teamRecord))
    },
    async team(slug, team) {
      return !!readSnapshot(await tx.get(teams(slug).doc(team)), teamRecord)
    },
    createTeam(slug, team) {
      tx.create(teams(slug).doc(team), { team })
    },
    async seats(slug, field, key) {
      return (await tx.get(seats(slug).where(field, '==', key))).docs.map((d) =>
        requiredSnapshot(d, teamMembership),
      )
    },
    assign(slug, seat) {
      tx.set(seats(slug).doc(seat.team + '_' + seat.user), seat)
    },
    drop(slug, team, user) {
      tx.delete(seats(slug).doc(team + '_' + user))
    },
  }
}
