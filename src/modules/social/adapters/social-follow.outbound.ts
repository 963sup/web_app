import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { restoreFollowEdge, restoreSocialCounter } from '../domain/social-follow.aggregates'
import type { SocialStore } from '../domain/social-follow.repositories'

function readEdge(id: string, fields: Record<string, unknown>) {
  const edge = restoreFollowEdge(fields)
  if (edge.id !== id) throw Error('Invalid follow edge key')
  return edge
}
function readCounter(id: string, fields: Record<string, unknown>) {
  const counter = restoreSocialCounter(fields)
  if (counter.accountId !== id) throw Error('Invalid social counter key')
  return counter
}
export function socialStore(db: Database, tx: Transaction): SocialStore {
  const follows = db.collection('socialFollows')
  const counters = db.collection('socialCounters')

  return {
    async getFollow(edgeId) {
      return readSnapshot(await tx.get(follows.doc(edgeId)), readEdge)
    },
    async listFollowers(accountId) {
      return (await tx.get(follows.where('followeeId', '==', accountId))).docs.map((doc) =>
        requiredSnapshot(doc, readEdge),
      )
    },
    async listFollowing(accountId) {
      return (await tx.get(follows.where('followerId', '==', accountId))).docs.map((doc) =>
        requiredSnapshot(doc, readEdge),
      )
    },
    saveFollow(edge) {
      tx.set(follows.doc(edge.id), edge)
    },
    deleteFollow(edgeId) {
      tx.delete(follows.doc(edgeId))
    },
    async getCounter(accountId) {
      return readSnapshot(await tx.get(counters.doc(accountId)), readCounter)
    },
    saveCounter(counter) {
      tx.set(counters.doc(counter.accountId), counter)
    },
  }
}
