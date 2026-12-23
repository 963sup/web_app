import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Assignment, Team } from '../../domain/team.aggregate'
import type { Teams } from '../../domain/team.repository'

export function teams(db: Database, tx: Transaction, org: string): Teams {
  const root = db.collection('organizations').doc(org)
  const nodes = root.collection('teams')
  const links = root.collection('teamMemberships')
  const ref = (team: string, user: string) => links.doc(team + '_' + user)
  return {
    async all() {
      return (await tx.get(nodes)).docs.map((d) => d.data() as Team)
    },
    async hasChildren(team) {
      return !(await tx.get(nodes.where('parent', '==', team).limit(1))).empty
    },
    async find(team) {
      return (await tx.get(nodes.doc(team))).data() as Team | undefined
    },
    save(team) {
      tx.set(nodes.doc(team.team), team)
    },
    deleteTeam(team) {
      tx.delete(nodes.doc(team))
    },
    async direct(team, user) {
      return (await tx.get(ref(team, user))).data() as Assignment | undefined
    },
    async assignments(user) {
      return (await tx.get(links.where('userId', '==', user))).docs.map(
        (d) => d.data() as Assignment,
      )
    },
    async roster(team, cursor) {
      const query = links.where('team', '==', team).orderBy('__name__').limit(25)
      return (await tx.get(cursor ? query.startAfter(team + '_' + cursor) : query)).docs.map(
        (d) => d.data() as Assignment,
      )
    },
    assign(entry) {
      tx.set(ref(entry.team, entry.userId), entry)
    },
    drop(team, user) {
      tx.delete(ref(team, user))
    },
  }
}
