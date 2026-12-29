import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import {
  restoreAchievementGrant,
  restoreAchievementReceipt,
} from '../domain/achievements-grant.aggregates'
import type { AchievementStore } from '../domain/achievements-grant.repositories'

export function achievementStore(db: Database, tx: Transaction): AchievementStore {
  const grants = db.collection('achievementGrants')
  const receipts = db.collection('achievementReceipts')

  return {
    async getGrant(key) {
      return readSnapshot(await tx.get(grants.doc(key)), restoreAchievementGrant)
    },
    async listGrantsByAccount(accountId) {
      return (await tx.get(grants.where('accountId', '==', accountId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreAchievementGrant),
      )
    },
    saveGrant(grant) {
      tx.set(grants.doc(grant.key), grant)
    },
    async getReceipt(key) {
      return readSnapshot(await tx.get(receipts.doc(key)), restoreAchievementReceipt)
    },
    saveReceipt(receipt) {
      tx.set(receipts.doc(receipt.key), receipt)
    },
  }
}
