import type { UserDirectoryPort } from '../../identity/contracts'
import {
  adjustSocialCounter,
  createFollowEdge,
  emptySocialCounter,
  followEdgeId,
} from '../domain/social-follow.aggregates'
import { assertCanFollow } from '../domain/social-follow.policies'
import type { SocialStore } from '../domain/social-follow.repositories'
import type { SocialListDto, SocialSummaryDto } from './social-follow.dtos'

export type SocialInput = {
  action?: string
  target?: string
}

async function resolvePersonalTarget(directory: UserDirectoryPort, raw: unknown) {
  const resolved = await directory.resolveOwner(raw)
  if (resolved.kind !== 'personal') throw Error('Only personal accounts can be followed')
  return resolved
}

export async function follow(
  store: SocialStore,
  directory: UserDirectoryPort,
  actor: string,
  input: SocialInput,
  now: number,
): Promise<SocialSummaryDto | SocialListDto | { following: boolean; followerCount: number }> {
  const { action } = input
  const target = await resolvePersonalTarget(directory, input.target)
  const targetId = target.targetId
  const isSelf = actor === targetId

  if (action === 'summary') {
    const [counter, edge] = await Promise.all([
      store.getCounter(targetId),
      isSelf ? Promise.resolve(undefined) : store.getFollow(followEdgeId(actor, targetId)),
    ])
    return {
      targetHandle: target.slug,
      followerCount: counter?.followerCount ?? 0,
      followingCount: counter?.followingCount ?? 0,
      isFollowing: Boolean(edge),
      isSelf,
    }
  }

  if (action === 'followers' || action === 'following') {
    const [edges, actorFollowing] = await Promise.all([
      action === 'followers' ? store.listFollowers(targetId) : store.listFollowing(targetId),
      store.listFollowing(actor),
    ])
    const followingSet = new Set(actorFollowing.map((edge) => edge.followeeId))
    const items = await Promise.all(
      edges.map(async (edge) => {
        const accountId = action === 'followers' ? edge.followerId : edge.followeeId
        const label = await directory.displayUser(accountId)
        return {
          accountId,
          handle: label.startsWith('@') ? label.slice(1) : label,
          isSelf: accountId === actor,
          isFollowing: followingSet.has(accountId),
        }
      }),
    )
    return { kind: action, items }
  }

  if (action !== 'follow' && action !== 'unfollow') throw Error('Unknown social action')
  assertCanFollow(actor, targetId)
  const following = action === 'follow'
  const edgeId = followEdgeId(actor, targetId)
  const [edge, actorCounter, targetCounter] = await Promise.all([
    store.getFollow(edgeId),
    store.getCounter(actor),
    store.getCounter(targetId),
  ])
  const targetState = targetCounter ?? emptySocialCounter(targetId, now)
  if (Boolean(edge) === following) return { following, followerCount: targetState.followerCount }
  const delta = following ? 1 : -1
  const nextActor = adjustSocialCounter(
    actorCounter ?? emptySocialCounter(actor, now),
    { followingDelta: delta },
    now,
  )
  const nextTarget = adjustSocialCounter(targetState, { followerDelta: delta }, now)
  if (following) store.saveFollow(createFollowEdge(actor, targetId, now))
  else store.deleteFollow(edgeId)
  store.saveCounter(nextActor)
  store.saveCounter(nextTarget)
  return { following, followerCount: nextTarget.followerCount }
}
