import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { restoreFollowEdge, restoreSocialCounter } from '../domain/social-follow.aggregates'
import type { SocialStore } from '../domain/social-follow.repositories'

export function socialStore(db: Database, tx: Transaction): SocialStore {
  const follows = db.collection('socialFollows')
  const counters = db.collection('socialCounters')

  return {
    async getFollow(edgeId) {
      return readSnapshot(await tx.get(follows.doc(edgeId)), restoreFollowEdge)
    },
    async listFollowers(accountId) {
      return (await tx.get(follows.where('followeeId', '==', accountId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreFollowEdge),
      )
    },
    async listFollowing(accountId) {
      return (await tx.get(follows.where('followerId', '==', accountId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreFollowEdge),
      )
    },
    saveFollow(edge) {
      tx.set(follows.doc(edge.id), edge)
    },
    deleteFollow(edgeId) {
      tx.delete(follows.doc(edgeId))
    },
    async getCounter(accountId) {
      return readSnapshot(await tx.get(counters.doc(accountId)), restoreSocialCounter)
    },
    saveCounter(counter) {
      tx.set(counters.doc(counter.accountId), counter)
    },
  }
}
