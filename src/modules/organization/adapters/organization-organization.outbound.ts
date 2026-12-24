import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { invitation, membership, organization } from './organization-registry-mapper.outbound'
import { teams } from './organization-team.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Registry } from '../domain/organization-organization.repositories'

export function registry(db: Database, tx: Transaction): Registry {
  const orgs = db.collection('organizations')
  const handles = db.collection('handles')
  const members = db.collection('memberships')
  const invites = db.collection('invitations')
  const key = (org: string, user: string) => org + '_' + user
  async function page<T>(
    restore: (id: string, row: Record<string, unknown>) => T,
    collection: typeof members,
    field: string,
    value: string,
    cursor: string,
  ) {
    const query = collection.where(field, '==', value).orderBy('__name__').limit(25)
    return (await tx.get(cursor ? query.startAfter(cursor) : query)).docs.map((d) =>
      requiredSnapshot(d, restore),
    )
  }
  return {
    teams: (org) => teams(db, tx, org),
    async load(org) {
      return readSnapshot(await tx.get(orgs.doc(org)), organization)
    },
    async handleTaken(org) {
      return (await tx.get(handles.doc(org))).exists
    },
    claimHandle(org) {
      tx.create(handles.doc(org), { kind: 'organization', targetId: org })
    },
    async member(org, user) {
      return readSnapshot(await tx.get(members.doc(key(org, user))), membership)
    },
    async invitation(org, user) {
      return readSnapshot(await tx.get(invites.doc(key(org, user))), invitation)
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
    list: (field, value, cursor) => page(membership, members, field, value, cursor),
    invites: (field, value, cursor) => page(invitation, invites, field, value, cursor),
  }
}
