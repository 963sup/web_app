import type { MembershipStore } from '../../membership/contracts'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { invitation, organization } from './organization-registry-mapper.outbound'
import type { TeamDirectory } from '../../team/contracts'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Registry } from '../domain/organization-organization.repositories'

export function registry(
  db: Database,
  tx: Transaction,
  directory: TeamDirectory,
  memberships: MembershipStore,
): Registry {
  const orgs = db.collection('organizations')
  const records = new Map<string, ReturnType<Registry['load']>>()
  const invites = db.collection('invitations')
  const key = (org: string, user: string) => org + '_' + user
  return {
    ...directory,
    ...memberships,
    load(org) {
      let record = records.get(org)
      if (!record) {
        record = tx.get(orgs.doc(org)).then((d) => readSnapshot(d, organization))
        records.set(org, record)
      }
      return record
    },
    async invitation(org, user) {
      return readSnapshot(await tx.get(invites.doc(key(org, user))), invitation)
    },
    save(v) {
      records.set(v.org, Promise.resolve(v))
      tx.set(orgs.doc(v.org), v)
    },
    send(v) {
      tx.set(invites.doc(key(v.org, v.target)), v)
    },
    async invites(field, value, cursor) {
      const query = invites.where(field, '==', value).orderBy('__name__').limit(25)
      return (await tx.get(cursor ? query.startAfter(cursor) : query)).docs.map((d) =>
        requiredSnapshot(d, invitation),
      )
    },
  }
}
