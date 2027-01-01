import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { grants } from '../application/authorization-business.dtos'
import type { Grant } from '../application/authorization-business.dtos'

export function businessGrants(db: Database, tx: Transaction, org: string) {
  const ref = db.collection('organizations').doc(org).collection('businessGrants').doc('current')
  return {
    async read() {
      const data = (await tx.get(ref)).data() ?? { revision: 0, items: [] }
      if (!grants(data) || !Number.isSafeInteger(data.revision)) throw Error('Invalid grants')
      return data
    },
    save(items: Array<Grant>, revision: number) {
      tx.set(ref, { items, revision })
    },
  }
}
