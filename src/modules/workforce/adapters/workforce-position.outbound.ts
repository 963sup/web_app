import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { assignment, position } from '../ports/workforce-position.ports'
import type { PositionStore } from '../ports/workforce-position.ports'
import { numeric, shape, text } from '../../../shared/primitives/schema'

export function positionStore(db: Database, tx: Transaction, org: string): PositionStore {
  const positions = db.collection('workforcePositions'),
    jobs = db.collection('workforceAssignments'),
    locks = db.collection('workforcePrimary'),
    receipts = db.collection('workforceReceipts')
  const ref = (key: string) => org + ':' + key
  function decode(data: unknown, id: string) {
    if (
      !position(data) ||
      data.org !== org ||
      ref(data.code) !== id ||
      !Number.isSafeInteger(data.revision) ||
      data.revision < 1
    )
      throw Error('Invalid position')
    return data
  }
  function decodeJob(data: unknown, id: string) {
    if (
      !assignment(data) ||
      data.org !== org ||
      ref(data.id) !== id ||
      !data.user ||
      !data.membership
    )
      throw Error('Invalid assignment')
    return data
  }
  return {
    async all() {
      return (await tx.get(positions.where('org', '==', org))).docs.map((d) =>
        decode(d.data(), d.id),
      )
    },
    async get(code) {
      const d = await tx.get(positions.doc(ref(code)))
      return d.exists ? decode(d.data(), d.id) : null
    },
    async history(code) {
      return (await tx.get(jobs.where('org', '==', org).where('code', '==', code))).docs
        .map((d) => decodeJob(d.data(), d.id))
        .sort((a, b) => b.start - a.start || a.id.localeCompare(b.id))
    },
    async current(id) {
      const d = await tx.get(jobs.doc(ref(id)))
      return decodeJob(d.data(), d.id)
    },
    async primary(user) {
      const d = await tx.get(locks.doc(ref(user)))
      if (!d.exists) return null
      const id = d.get('id')
      if (!text(id) || !id) throw Error('Invalid primary')
      return id
    },
    async receipt(key) {
      const d = await tx.get(receipts.doc(ref(key)))
      if (!d.exists) return null
      const v: unknown = d.data()
      if (!shape({ signature: text, revision: numeric })(v)) throw Error('Invalid receipt')
      return v
    },
    commit(p, key, signature, a) {
      tx.set(positions.doc(ref(p.code)), p)
      tx.create(receipts.doc(ref(key)), { signature, revision: p.revision })
      if (a) {
        const job = jobs.doc(ref(a.id)),
          lock = locks.doc(ref(a.user))
        if (a.end) {
          tx.update(job, { ...a })
          tx.delete(lock)
        } else {
          tx.create(job, a)
          tx.create(lock, { id: a.id })
        }
      }
    },
  }
}
