import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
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

function stripAtPrefix(label: string): string {
  return label.startsWith('@') ? label.slice(1) : label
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
          handle: stripAtPrefix(label),
          isSelf: accountId === actor,
          isFollowing: followingSet.has(accountId),
        }
      }),
    )
    return { kind: action, items }
  }

  if (action === 'follow') {
    assertCanFollow(actor, targetId)
    const edgeId = followEdgeId(actor, targetId)
    // Phase 1: execute all reads before any writes (Firestore transaction invariant).
    const [existingEdge, actorCounterRaw, targetCounterRaw] = await Promise.all([
      store.getFollow(edgeId),
      store.getCounter(actor),
      store.getCounter(targetId),
    ])
    const targetCounter = targetCounterRaw ?? emptySocialCounter(targetId, now)
    if (existingEdge) {
      return { following: true, followerCount: targetCounter.followerCount }
    }
    const actorCounter = actorCounterRaw ?? emptySocialCounter(actor, now)
    const nextActorCounter = adjustSocialCounter(actorCounter, { followingDelta: 1 }, now)
    const nextTargetCounter = adjustSocialCounter(targetCounter, { followerDelta: 1 }, now)
    store.saveFollow(createFollowEdge(actor, targetId, now))
    store.saveCounter(nextActorCounter)
    store.saveCounter(nextTargetCounter)
    return { following: true, followerCount: nextTargetCounter.followerCount }
  }

  if (action === 'unfollow') {
    assertCanFollow(actor, targetId)
    const edgeId = followEdgeId(actor, targetId)
    // Phase 1: execute all reads before any writes (Firestore transaction invariant).
    const [existingEdge, actorCounterRaw, targetCounterRaw] = await Promise.all([
      store.getFollow(edgeId),
      store.getCounter(actor),
      store.getCounter(targetId),
    ])
    const targetCounter = targetCounterRaw ?? emptySocialCounter(targetId, now)
    if (!existingEdge) {
      return { following: false, followerCount: targetCounter.followerCount }
    }
    const actorCounter = actorCounterRaw ?? emptySocialCounter(actor, now)
    const nextActorCounter = adjustSocialCounter(actorCounter, { followingDelta: -1 }, now)
    const nextTargetCounter = adjustSocialCounter(targetCounter, { followerDelta: -1 }, now)
    store.deleteFollow(edgeId)
    store.saveCounter(nextActorCounter)
    store.saveCounter(nextTargetCounter)
    return { following: false, followerCount: nextTargetCounter.followerCount }
  }

  throw Error('Unknown social action')
}
