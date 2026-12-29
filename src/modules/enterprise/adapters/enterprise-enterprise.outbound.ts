import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import {
  affiliation,
  enterpriseRecord,
  teamMembership,
  teamRecord,
} from './enterprise-enterprise-mapper.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { GroupStore } from '../domain/enterprise-enterprise.repositories'

export function groups(db: Database, tx: Transaction): GroupStore {
  const records = db.collection('enterprises')
  const links = db.collection('affiliations')
  const teams = (slug: string) => records.doc(slug).collection('teams')
  const seats = (slug: string) => records.doc(slug).collection('seats')
  return {
    async get(slug) {
      return readSnapshot(await tx.get(records.doc(slug)), enterpriseRecord)
    },
    create(group) {
      tx.create(records.doc(group.slug), group)
    },
    updateOwners(slug, owners) {
      tx.update(records.doc(slug), { owners: [...owners] })
    },
    updatePolicy(slug, policy) {
      tx.update(records.doc(slug), { policy: { ...policy } })
    },
    async owned(user) {
      return (await tx.get(records.where('owners', 'array-contains', user))).docs.map(
        (d) => requiredSnapshot(d, enterpriseRecord).slug,
      )
    },
    async link(org) {
      return readSnapshot(await tx.get(links.doc(org)), affiliation)
    },
    async links(slug) {
      return (await tx.get(links.where('enterprise', '==', slug))).docs.map((d) =>
        requiredSnapshot(d, affiliation),
      )
    },
    save(link) {
      tx.set(links.doc(link.org), link)
    },
    detach(org) {
      tx.delete(links.doc(org))
    },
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
