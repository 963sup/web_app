import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { assignment, team as restoreTeam } from './organization-registry-mapper.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Teams } from '../domain/organization-team.repositories'

export function teams(db: Database, tx: Transaction, org: string): Teams {
  const root = db.collection('organizations').doc(org)
  const nodes = root.collection('teams')
  const links = root.collection('teamMemberships')
  const ref = (team: string, user: string) => links.doc(team + '_' + user)
  return {
    async generation(team) {
      const snap = await tx.get(nodes.doc(team))
      const at = snap.createTime
      return at ? at.seconds + '.' + at.nanoseconds : null
    },
    async all() {
      return (await tx.get(nodes)).docs.map((d) => requiredSnapshot(d, restoreTeam))
    },
    async hasChildren(team) {
      return !(await tx.get(nodes.where('parent', '==', team).limit(1))).empty
    },
    async find(team) {
      return readSnapshot(await tx.get(nodes.doc(team)), restoreTeam)
    },
    save(team) {
      tx.set(nodes.doc(team.team), team)
    },
    deleteTeam(team) {
      tx.delete(nodes.doc(team))
    },
    async direct(team, user) {
      return readSnapshot(await tx.get(ref(team, user)), assignment)
    },
    async assignments(user) {
      return (await tx.get(links.where('userId', '==', user))).docs.map((d) =>
        requiredSnapshot(d, assignment),
      )
    },
    async roster(team, cursor) {
      const query = links.where('team', '==', team).orderBy('__name__').limit(25)
      return (await tx.get(cursor ? query.startAfter(team + '_' + cursor) : query)).docs.map((d) =>
        requiredSnapshot(d, assignment),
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
