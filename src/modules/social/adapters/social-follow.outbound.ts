import { handle } from '../../../shared/primitives/handle'
import { timestamp } from '../../../shared/primitives/values'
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
export function socialStore(
  db: Database,
  tx: Transaction,
): SocialStore & {
  followsOrg: (actor: string, org: string) => Promise<boolean>
  followedOrgs: (actor: string) => Promise<Array<{ org: string; since: number }>>
  setOrgFollow: (actor: string, org: string, active: boolean, now: number) => Promise<void>
} {
  const orgs = db.collection('organizationFollows')
  const key = (actor: string, org: string) => actor + '_' + org
  const follows = db.collection('socialFollows')
  const counters = db.collection('socialCounters')

  return {
    async followsOrg(actor, org) {
      return (await tx.get(orgs.doc(key(actor, org)))).exists
    },
    async followedOrgs(actor) {
      return (await tx.get(orgs.where('followerId', '==', actor))).docs.map((doc) => {
        const { organizationId, createdAt }: Record<string, unknown> = doc.data()
        if (
          typeof organizationId !== 'string' ||
          typeof createdAt !== 'number' ||
          handle(organizationId) !== organizationId ||
          doc.id !== key(actor, organizationId)
        )
          throw Error('Invalid organization follow')
        return { org: organizationId, since: timestamp(createdAt) }
      })
    },
    async setOrgFollow(actor, org, active, now) {
      const ref = orgs.doc(key(actor, org))
      if (!active) tx.delete(ref)
      else if (!(await tx.get(ref)).exists)
        tx.create(ref, { followerId: actor, organizationId: org, createdAt: now })
    },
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
