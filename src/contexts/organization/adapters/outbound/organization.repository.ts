import { teams } from './team.repository'
import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Organization } from '../../domain/organization.aggregate'
import type { Registry } from '../../domain/organization.repository'
import type { Membership } from '../../domain/membership.aggregate'
import type { Invitation } from '../../domain/invitation.aggregate'

export function registry(db: Database, tx: Transaction): Registry {
  const orgs = db.collection('organizations')
  const members = db.collection('memberships')
  const invites = db.collection('invitations')
  const key = (org: string, user: string) => org + '_' + user
  async function page<T>(collection: typeof members, field: string, value: string, cursor: string) {
    const query = collection.where(field, '==', value).orderBy('__name__').limit(25)
    return (await tx.get(cursor ? query.startAfter(cursor) : query)).docs.map((d) => d.data() as T)
  }
  return {
    teams: (org) => teams(db, tx, org),
    async load(org) {
      return (await tx.get(orgs.doc(org))).data() as Organization | undefined
    },
    async member(org, user) {
      return (await tx.get(members.doc(key(org, user)))).data() as Membership | undefined
    },
    async invitation(org, user) {
      return (await tx.get(invites.doc(key(org, user)))).data() as Invitation | undefined
    },
    save(v) {
      tx.set(orgs.doc(v.org), v)
    },
    join(v) {
      tx.set(members.doc(key(v.org, v.userId)), v)
    },
    remove(org, user) {
      tx.delete(members.doc(key(org, user)))
    },
    send(v) {
      tx.set(invites.doc(key(v.org, v.target)), v)
    },
    list: (field, value, cursor) => page<Membership>(members, field, value, cursor),
    invites: (field, value, cursor) => page<Invitation>(invites, field, value, cursor),
  }
}
