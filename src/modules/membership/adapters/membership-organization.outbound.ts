import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { handle } from '../../../shared/primitives/handle'
import { invariant, uuidV4 } from '../../../shared/primitives/values'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Membership } from '../domain/membership-organization.aggregates'
import type { MembershipStore } from '../ports/membership-store.ports'

function restore(id: string, r: Record<string, unknown>): Membership {
  const { org, userId, revision, role } = r
  invariant(
    typeof org === 'string' &&
      handle(org) === org &&
      typeof userId === 'string' &&
      id === org + '_' + uuidV4(userId) &&
      typeof revision === 'string' &&
      (role === 'owner' || role === 'member'),
  )
  return { org, userId, revision: uuidV4(revision), role }
}
export function membershipStore(db: Database, tx: Transaction): MembershipStore {
  const members = db.collection('memberships')
  const key = (org: string, user: string) => org + '_' + user
  const reads = new Map<string, ReturnType<MembershipStore['member']>>()
  return {
    member(org, user) {
      const id = key(org, user)
      let value = reads.get(id)
      if (!value) {
        value = tx.get(members.doc(id)).then((d) => readSnapshot(d, restore))
        reads.set(id, value)
      }
      return value
    },
    join(v) {
      const id = key(v.org, v.userId)
      reads.set(id, Promise.resolve(v))
      tx.set(members.doc(id), v)
    },
    remove(org, user) {
      const id = key(org, user)
      reads.set(id, Promise.resolve(undefined))
      tx.delete(members.doc(id))
    },
    async list(field, value, cursor) {
      const query = members.where(field, '==', value).orderBy('__name__').limit(25)
      return (await tx.get(cursor ? query.startAfter(cursor) : query)).docs.map((d) => {
        const member = requiredSnapshot(d, restore)
        reads.set(d.id, Promise.resolve(member))
        return member
      })
    },
  }
}
