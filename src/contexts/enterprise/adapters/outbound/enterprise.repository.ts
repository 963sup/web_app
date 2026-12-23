import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Enterprise, Link, Seat } from '../../domain/enterprise.aggregate'
import type { GroupStore } from '../../domain/enterprise.repository'

export function groups(db: Database, tx: Transaction): GroupStore {
  const records = db.collection('enterprises')
  const links = db.collection('affiliations')
  const teams = (slug: string) => records.doc(slug).collection('teams')
  const seats = (slug: string) => records.doc(slug).collection('seats')
  return {
    async get(slug) {
      return (await tx.get(records.doc(slug))).data() as Enterprise | undefined
    },
    create(group) {
      tx.create(records.doc(group.slug), group)
    },
    async owned(user) {
      return (await tx.get(records.where('owner', '==', user))).docs.map((d) => d.id)
    },
    async link(org) {
      return (await tx.get(links.doc(org))).data() as Link | undefined
    },
    async links(slug) {
      return (await tx.get(links.where('enterprise', '==', slug))).docs.map((d) => d.data() as Link)
    },
    save(link) {
      tx.set(links.doc(link.org), link)
    },
    detach(org) {
      tx.delete(links.doc(org))
    },
    async teams(slug) {
      return (await tx.get(teams(slug))).docs.map((d) => d.id)
    },
    async team(slug, team) {
      return (await tx.get(teams(slug).doc(team))).exists
    },
    createTeam(slug, team) {
      tx.create(teams(slug).doc(team), { team })
    },
    async seats(slug, field, key) {
      return (await tx.get(seats(slug).where(field, '==', key))).docs.map((d) => d.data() as Seat)
    },
    assign(slug, seat) {
      tx.set(seats(slug).doc(seat.team + '_' + seat.user), seat)
    },
    drop(slug, team, user) {
      tx.delete(seats(slug).doc(team + '_' + user))
    },
  }
}
